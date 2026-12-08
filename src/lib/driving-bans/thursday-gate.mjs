/**
 * Thursday technical gate for the canonical Driving Bans registry: the current and the next month are evaluated
 * separately; the rolling 12-month outlook is reported as a metric only. Read-only: never fetches or interprets law,
 * never refreshes timestamps and never produces NO_BAN.
 */
import assert from 'node:assert/strict';
import { includesWindow, isDate, ruleEnd, shiftDate } from './core.mjs';

export const MONTH_GATE_STATES = Object.freeze(['COMPLETE', 'PARTIAL', 'UNVERIFIED', 'STALE']);
export const GATE_RESULTS = Object.freeze(['PASS', 'WARN', 'FAIL']);
const DAY = 86400000;

/**
 * Most recent occurrence, at or before `now`, of a GitHub Actions schedule of the form 'M H * * D[,D…]' (UTC).
 * A delayed run is evaluated for the slot it was scheduled for, not for the wall clock at which it started.
 */
export function lastScheduledSlot(cron, now) {
  assert(Number.isFinite(now?.getTime?.()), 'Invalid gate clock');
  const match = /^(\d{1,2}) (\d{1,2}) \* \* ([0-7](?:,[0-7])*)$/.exec(String(cron ?? '').trim());
  assert(match, `Unsupported schedule for slot evaluation: ${cron}`);
  const minute = Number(match[1]), hour = Number(match[2]);
  assert(minute < 60 && hour < 24, `Invalid schedule time: ${cron}`);
  const days = new Set(match[3].split(',').map(d => Number(d) % 7));
  for (let back = 0; back <= 7; back++) {
    const slot = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back, hour, minute));
    if (days.has(slot.getUTCDay()) && slot.getTime() <= now.getTime()) return slot;
  }
  throw new Error(`No slot of ${cron} within 7 days before ${now.toISOString()}`);
}

const monthEnd = date => { const [y, m] = date.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

/**
 * Jurisdictions for which DAJC publishes a verified claim in a period: a verified legal-ban rule still legally valid
 * in it, a PRIMARY_VERIFIED jurisdiction, or a verified NO_BAN. A gap in their review is an outage, not a known blind
 * spot. A jurisdiction whose only verified rules have legally ended (e.g. a past season) is not maintained.
 */
export function maintainedJurisdictions(data, period = null) {
  const from = period?.from ?? '0000-01-01';
  const codes = data.rules.filter(r => r.status === 'ACTIVE' && r.verification_state === 'PRIMARY_VERIFIED' && (r.restriction_class ?? 'LEGAL_DRIVING_BAN') === 'LEGAL_DRIVING_BAN' && ruleEnd(r) >= from).map(r => r.jurisdiction);
  for (const row of data.jurisdictions) if (row.verification_state === 'PRIMARY_VERIFIED') codes.push(row.jurisdiction);
  return new Set(codes);
}

function classifyMonth(view, data, period, { canBeStale }) {
  const maintained = maintainedJurisdictions(data, period);
  const rows = view.jurisdictions.map(row => {
    const entry = row.monthly_coverage.find(m => m.from === period.from);
    assert(entry, `Missing monthly coverage ${row.jurisdiction} ${period.from}`);
    const reviewed = includesWindow(row.reviewed_span, period);
    // Not reviewed, not waiting for an official instrument, and verified bans of this jurisdiction are published.
    const unreviewed = maintained.has(row.jurisdiction) && !reviewed && entry.status !== 'AWAITING_OFFICIAL_PUBLICATION';
    return { jurisdiction: row.jurisdiction, status: entry.status, reviewed, unreviewed, event_count: entry.event_count, source_unavailable: row.verification_state === 'SOURCE_UNAVAILABLE', failures: row.coverage_failures.filter(f => f !== 'ACTIVE_WINDOW_NOT_REVERIFIED') };
  });
  const pick = predicate => rows.filter(predicate).map(r => r.jurisdiction);
  const verified = pick(r => r.status === 'VERIFIED');
  const partial = pick(r => r.status === 'PARTIAL');
  const awaiting = pick(r => r.status === 'AWAITING_OFFICIAL_PUBLICATION');
  const unverified = pick(r => r.status === 'UNVERIFIED');
  const unreviewed = pick(r => r.unreviewed);
  const stale = canBeStale ? unreviewed : [];
  const state = stale.length ? 'STALE' : verified.length === rows.length ? 'COMPLETE' : verified.length + partial.length + awaiting.length ? 'PARTIAL' : 'UNVERIFIED';
  return {
    month: period.from.slice(0, 7), from: period.from, to: period.to, state,
    counts: { tracked: rows.length, verified: verified.length, partial: partial.length, awaiting_official_publication: awaiting.length, unverified: unverified.length, stale: stale.length },
    verified, partial, awaiting_official_publication: awaiting, unverified, stale,
    review_due: canBeStale ? [] : unreviewed,
    source_unavailable: pick(r => r.source_unavailable),
    events: rows.reduce((sum, r) => sum + r.event_count, 0),
    maintained: [...maintained].sort(),
    known_gaps: Object.fromEntries(rows.filter(r => maintained.has(r.jurisdiction) && r.status !== 'VERIFIED' && r.failures.length).map(r => [r.jurisdiction, r.failures])),
  };
}

/**
 * @param {any} view  snapshot evaluated at the scheduled slot (its window and operational horizon define the months)
 * @param {any} data  hydrated canonical registry
 * @param {{runAt: Date, slot?: Date, maxSweepAgeDays?: number, nextMonthDueDays?: number}} options
 *   runAt: wall clock of the run (only checks recorded at or before it count as fresh);
 *   slot: scheduled slot the run belongs to (defaults to runAt)
 */
export function evaluateThursdayGate(view, data, { runAt, slot = runAt, maxSweepAgeDays = 8, nextMonthDueDays = 7 }) {
  assert(Number.isFinite(runAt?.getTime?.()) && Number.isFinite(slot?.getTime?.()) && slot.getTime() <= runAt.getTime(), 'Invalid gate clocks');
  assert(Number.isFinite(maxSweepAgeDays) && maxSweepAgeDays > 0 && Number.isInteger(nextMonthDueDays) && nextMonthDueDays >= 0, 'Invalid gate limits');
  const horizon = view.operational_horizon;
  assert(isDate(horizon?.from) && isDate(horizon?.to), 'Snapshot without operational horizon');
  const currentPeriod = { from: horizon.from, to: monthEnd(horizon.from) };
  const nextPeriod = { from: shiftDate(currentPeriod.to, 1), to: monthEnd(shiftDate(currentPeriod.to, 1)) };
  // Only the slot's own Prague-local date decides whether the next month is due: a run delayed past midnight or
  // past a month boundary must not move the evaluated period.
  const daysToNextMonth = Math.round((Date.parse(`${nextPeriod.from}T00:00:00Z`) - Date.parse(`${horizon.from}T00:00:00Z`)) / DAY);
  const nextDue = daysToNextMonth <= nextMonthDueDays;
  const current = classifyMonth(view, data, currentPeriod, { canBeStale: true });
  const next = { ...classifyMonth(view, data, nextPeriod, { canBeStale: nextDue }), days_until_start: daysToNextMonth, due: nextDue };
  // Sweep freshness: the least recently checked jurisdiction decides, and a check recorded after the run is unknown.
  const checks = view.jurisdictions.map(j => (j.last_checked && Date.parse(j.last_checked) <= runAt.getTime()) ? j.last_checked : null);
  const unknownChecks = view.jurisdictions.filter((_, i) => checks[i] === null).map(j => j.jurisdiction);
  const oldest = unknownChecks.length ? null : [...checks].sort()[0];
  const ageDays = oldest ? (runAt.getTime() - Date.parse(oldest)) / DAY : null;
  const sweep = { oldest_jurisdiction_check: oldest, oldest_check_age_days: ageDays === null ? null : Math.round(ageDays * 10) / 10, max_age_days: maxSweepAgeDays, without_known_check: unknownChecks, stale: ageDays === null || ageDays > maxSweepAgeDays };
  const outlook = view.jurisdictions[0].monthly_coverage.map((m, i) => {
    const rows = view.jurisdictions.map(j => j.monthly_coverage[i]);
    const count = status => rows.filter(r => r.status === status).length;
    return { month: m.from.slice(0, 7), verified: count('VERIFIED'), partial: count('PARTIAL'), awaiting_official_publication: count('AWAITING_OFFICIAL_PUBLICATION'), unverified: count('UNVERIFIED') };
  });
  const reasons = [];
  if (sweep.stale) reasons.push(sweep.oldest_jurisdiction_check ? `SWEEP_STALE: oldest jurisdiction check ${sweep.oldest_check_age_days} days old (limit ${maxSweepAgeDays})` : `SWEEP_STALE: no check known at run time for ${unknownChecks.join(',')}`);
  if (current.state === 'STALE') reasons.push(`CURRENT_MONTH_NOT_REVIEWED ${current.month}: ${current.stale.join(',')}`);
  if (next.state === 'STALE') reasons.push(`NEXT_MONTH_NOT_REVIEWED_BEFORE_START ${next.month} (${daysToNextMonth} days): ${next.stale.join(',')}`);
  const warnings = next.review_due.length ? [`NEXT_MONTH_REVIEW_DUE ${next.month} in ${daysToNextMonth} days: ${next.review_due.join(',')}`] : [];
  return {
    result: reasons.length ? 'FAIL' : warnings.length ? 'WARN' : 'PASS',
    reasons, warnings,
    evaluated_slot: slot.toISOString(), run_at: runAt.toISOString(), delay_minutes: Math.round((runAt.getTime() - slot.getTime()) / 60000),
    dataset_version: view.dataset_version,
    current_month: current, next_month: next, sweep,
    outlook_metric: { note: 'Metric only: later months often await annual instruments; never a gate condition and never NO_BAN.', months: outlook },
    legal_review_performed: false,
  };
}

export function renderGateMarkdown(gate) {
  const line = m => `| ${m.month} | **${m.state}** | ${m.counts.verified} | ${m.counts.partial} | ${m.counts.awaiting_official_publication} | ${m.counts.unverified} | ${m.stale.join(', ') || '–'} | ${m.review_due.join(', ') || '–'} |`;
  return [
    `# Driving Bans Thursday gate: ${gate.result}`, '',
    `- Evaluated slot: ${gate.evaluated_slot} (run ${gate.run_at}, delay ${gate.delay_minutes} min)`,
    `- Dataset: ${gate.dataset_version}`,
    `- Oldest jurisdiction check: ${gate.sweep.oldest_jurisdiction_check ?? 'unknown'} (${gate.sweep.oldest_check_age_days ?? '–'} days, limit ${gate.sweep.max_age_days})`, '',
    '| Month | State | Verified | Partial | Awaiting publication | Unverified | Stale | Review due |', '|---|---|---|---|---|---|---|---|',
    line(gate.current_month), line(gate.next_month), '',
    ...gate.reasons.map(r => `- FAIL: ${r}`), ...gate.warnings.map(w => `- WARN: ${w}`), '',
    'Outlook (metric only): ' + gate.outlook_metric.months.map(m => `${m.month} ${m.verified}V/${m.partial}P/${m.awaiting_official_publication}A`).join(', '), '',
    '> Technical gate only. No legal source was fetched; UNKNOWN is never NO_BAN.',
  ].join('\n');
}
