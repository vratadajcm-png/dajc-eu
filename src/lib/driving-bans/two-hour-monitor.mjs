/**
 * Two-hour operational watch of all 50 Driving Bans jurisdictions.
 * Read-only for the legal registry: never writes canonical.json, never
 * refreshes last_verified/last_checked, never publishes a ban and never
 * treats an unavailable source as an open road.
 */
import { createHash } from 'node:crypto';
import { dajcEuropeCoverage, corridorOnlyJurisdictions } from '../../../config/europe-coverage.mjs';
import { hostPolicyFor } from '../../../config/driving-ban-sources/monitor-policy.mjs';
import { withinAllowedWindow, isSoftBlockPage, isBotChallenge } from './source-monitor.mjs';
import { adaptRetrievedDocument, findingsFromAdapter } from './operational-adapters.mjs';
import {
  buildOperationalWatchPlan, operationalCheckWindow, classifyFindingVerification, hostOf, OPERATIONAL_CATEGORIES,
} from './operational-coverage.mjs';

export const TWO_HOUR_MONITOR_SCHEMA = 'dajc.driving-bans.two-hour-monitor/1';
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

export function watchAllowedHosts(plan, extraHosts = []) {
  const hosts = new Set(extraHosts);
  for (const target of plan.targets) {
    const host = hostOf(target.url);
    if (host) hosts.add(host);
  }
  return [...hosts];
}

function availabilityOf(result) {
  if (result?.ok) return 'REACHABLE';
  if (result?.availability === 'REJECTED') return 'REJECTED';
  if (result?.code === 'ACCESS_BLOCKED' || isBotChallenge(result?.http_status, result?.snippet)) return 'ACCESS_BLOCKED';
  return 'SOURCE_UNAVAILABLE';
}

/**
 * @param {{ plan: any, fetcher: (url: string) => Promise<any>, previous?: any, now?: Date, only?: string[] | null, maxTargets?: number }} args
 */
export async function runTwoHourMonitor({
  plan, fetcher, previous = null, now = new Date(), only = null, maxTargets = Infinity, hostIntervalMs = 0,
} = {}) {
  if (!plan?.targets?.length) throw new Error('Watch plan has no targets');
  const window = operationalCheckWindow(now);
  const previousById = new Map((previous?.results || []).map(row => [row.source_id, row]));
  const previousFindingIds = new Set((previous?.findings || []).map(row => row.dedupe_key));
  const results = [];
  const findings = [];
  const lastHostAt = new Map();
  let attempted = 0;
  for (const target of plan.targets) {
    if (only && !only.includes(target.jurisdiction)) continue;
    if (attempted >= maxTargets) break;
    attempted++;
    const host = hostOf(target.url);
    const policy = host ? hostPolicyFor(host) : null;
    if (policy?.state === 'ACCESS_BLOCKED') {
      results.push(recordResult(target, { availability: 'ACCESS_BLOCKED', code: 'ACCESS_BLOCKED', message: policy.reason }, previousById.get(target.source_id), now));
      continue;
    }
    if (policy?.allowedWindow && !withinAllowedWindow(policy.allowedWindow, now)) {
      results.push(recordResult(target, { availability: 'DEFERRED_PROVIDER_TERMS', code: 'DEFERRED_PROVIDER_TERMS', message: 'Provider terms defer automated access at this hour' }, previousById.get(target.source_id), now));
      continue;
    }
    if (host && hostIntervalMs > 0 && lastHostAt.has(host)) {
      const wait = hostIntervalMs - (Date.now() - lastHostAt.get(host));
      if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
    }
    let fetched;
    try { fetched = await fetcher(target.url); }
    catch (error) { fetched = { ok: false, availability: 'SOURCE_UNAVAILABLE', code: 'FETCH_THREW', message: error.message }; }
    if (host) lastHostAt.set(host, Date.now());
    if (fetched?.ok && isSoftBlockPage(fetched.bytes, fetched.content_type)) {
      fetched = { ok: false, availability: 'ACCESS_BLOCKED', code: 'SOFT_BLOCK', http_status: fetched.http_status, snippet: '' };
    }
    const availability = availabilityOf(fetched);
    let adapted = null;
    if (fetched?.ok) {
      adapted = await adaptRetrievedDocument({ bytes: fetched.bytes, contentType: fetched.content_type, source: target, retrievedAt: fetched.retrieved_at || now.toISOString() });
      findings.push(...findingsFromAdapter(adapted, target, previousFindingIds));
    }
    const previousRow = previousById.get(target.source_id);
    const content_sha256 = fetched?.ok ? (fetched.sha256 || sha256(fetched.bytes)) : previousRow?.content_sha256 || null;
    const changed = Boolean(fetched?.ok && previousRow?.content_sha256 && previousRow.content_sha256 !== content_sha256);
    results.push({
      source_id: target.source_id,
      jurisdiction: target.jurisdiction,
      url: target.url,
      role: target.role,
      protocol: adapted?.protocol || target.protocol,
      origin: target.origin,
      fallback: Boolean(target.fallback),
      availability,
      http_status: fetched?.http_status ?? null,
      code: fetched?.ok ? null : fetched?.code || availability,
      content_sha256,
      previous_sha256: previousRow?.content_sha256 || null,
      changed_since_last_run: changed,
      retrieved_at: fetched?.ok ? (fetched.retrieved_at || now.toISOString()) : null,
      last_good_at: fetched?.ok ? (fetched.retrieved_at || now.toISOString()) : previousRow?.last_good_at || previousRow?.retrieved_at || null,
      item_count: adapted?.items?.length || 0,
      geometry_available: Boolean(adapted?.geometry?.coordinates),
      categories: target.categories,
    });
  }

  const jurisdictions = dajcEuropeCoverage.map(([code, name]) => {
    const rows = results.filter(row => row.jurisdiction === code);
    const primary = rows.filter(row => row.role === 'PRIMARY');
    const reachablePrimary = primary.filter(row => row.availability === 'REACHABLE');
    const unavailable = rows.filter(row => row.availability !== 'REACHABLE' && row.availability !== 'DEFERRED_PROVIDER_TERMS');
    const secondaryOk = rows.filter(row => row.role === 'SECONDARY' && row.availability === 'REACHABLE');
    const verification = classifyFindingVerification({
      primary: reachablePrimary[0] ? { ok: true, role: 'PRIMARY', url: reachablePrimary[0].url } : null,
      secondaries: secondaryOk.map(row => ({ ok: true, url: row.url, title: row.source_id })),
      unavailable: primary.length > 0 && reachablePrimary.length === 0,
    });
    const categories = Object.fromEntries(OPERATIONAL_CATEGORIES.map(category => {
      const relevant = rows.filter(row => (row.categories || []).includes(category));
      const reachable = relevant.filter(row => row.availability === 'REACHABLE');
      // Retrieval is not legal verification. Categories stay UNVERIFIED unless
      // every relevant primary source is unavailable.
      const state = relevant.length && reachable.length === 0 && relevant.every(row => row.role === 'PRIMARY')
        ? 'SOURCE_UNAVAILABLE'
        : 'UNVERIFIED';
      return [category, { state, reachable: reachable.length, watched: relevant.length }];
    }));
    return {
      jurisdiction: code, name,
      corridor_only: corridorOnlyJurisdictions.includes(code),
      watched: rows.length,
      reachable_primary: reachablePrimary.length,
      availability: reachablePrimary.length ? 'REACHABLE' : rows.length ? 'SOURCE_UNAVAILABLE' : 'UNVERIFIED',
      verification_state: reachablePrimary.length ? 'UNVERIFIED' : verification,
      unavailable_sources: unavailable.map(row => ({ source_id: row.source_id, url: row.url, availability: row.availability, code: row.code })),
      secondary_verified: [],
      categories,
      changed_sources: rows.filter(row => row.changed_since_last_run).map(row => row.source_id),
    };
  });

  const checked = results.length;
  const reachable = results.filter(row => row.availability === 'REACHABLE').length;
  return {
    schema_version: 1,
    schema: TWO_HOUR_MONITOR_SCHEMA,
    generated_at: now.toISOString(),
    window,
    legal_review_performed: false,
    registry_written: false,
    tracked: dajcEuropeCoverage.length,
    results,
    findings: dedupeFindings(findings),
    jurisdictions,
    unavailable_sources: results.filter(row => row.availability !== 'REACHABLE').map(row => ({
      source_id: row.source_id, jurisdiction: row.jurisdiction, url: row.url, availability: row.availability, code: row.code,
    })),
    primary_source_availability: {
      checked: results.filter(row => row.role === 'PRIMARY').length,
      reachable: results.filter(row => row.role === 'PRIMARY' && row.availability === 'REACHABLE').length,
      unavailable: results.filter(row => row.role === 'PRIMARY' && row.availability !== 'REACHABLE').length,
    },
    summary: {
      targets_checked: checked,
      reachable,
      unavailable: checked - reachable,
      changed: results.filter(row => row.changed_since_last_run).length,
      findings: findings.length,
      jurisdictions_with_reachable_primary: jurisdictions.filter(row => row.reachable_primary > 0).length,
    },
    note: 'Two-hour watch records availability and content hashes. It does not verify law, does not create bans and does not confirm that a road is open.',
  };
}

function recordResult(target, failure, previous, now) {
  return {
    source_id: target.source_id, jurisdiction: target.jurisdiction, url: target.url, role: target.role,
    protocol: target.protocol, origin: target.origin, fallback: Boolean(target.fallback),
    availability: failure.availability, http_status: failure.http_status ?? null, code: failure.code,
    content_sha256: previous?.content_sha256 || null, previous_sha256: previous?.content_sha256 || null,
    changed_since_last_run: false, retrieved_at: null, last_good_at: previous?.last_good_at || previous?.retrieved_at || null,
    item_count: 0, geometry_available: false, categories: target.categories, checked_at: now.toISOString(),
    message: failure.message || null,
  };
}

export function dedupeFindings(findings) {
  const seen = new Set();
  const out = [];
  for (const finding of findings) {
    if (seen.has(finding.dedupe_key)) continue;
    seen.add(finding.dedupe_key);
    out.push(finding);
  }
  return out;
}

export function twoHourMonitorMarkdown(report) {
  const lines = [
    '# Driving Bans two-hour operational watch',
    '',
    `- Generated: ${report.generated_at}`,
    `- Window: ${report.window.current_month.month} + ${report.window.next_month.month} (Europe/Prague)`,
    `- Tracked jurisdictions: ${report.tracked}`,
    `- Targets checked: ${report.summary.targets_checked}; reachable ${report.summary.reachable}; unavailable ${report.summary.unavailable}`,
    `- Jurisdictions with at least one reachable primary source: ${report.summary.jurisdictions_with_reachable_primary}/50`,
    '',
    '| Jurisdiction | Watched | Reachable primary | Availability | Changed |',
    '|---|---|---|---|---|',
    ...report.jurisdictions.map(row => `| ${row.jurisdiction} | ${row.watched} | ${row.reachable_primary} | ${row.availability} | ${row.changed_sources.join(', ') || '–'} |`),
    '',
    '> Technical watch only. No legal source was interpreted. Unavailable is not an open road and not NO_BAN.',
  ];
  return lines.join('\n');
}

export { buildOperationalWatchPlan };
