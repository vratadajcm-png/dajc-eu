/**
 * Machine-readable operational state of DAJC.eu Driving Bans and EU Oversize Weekly for the DAJC Operations Hub
 * (contract: docs/OPERATIONS_HUB_INTEGRATION.md). Read-only and computed at request time from the same data the
 * public pages use; it never fetches law, never refreshes verification dates and never turns UNKNOWN into NO_BAN.
 */
import { snapshot } from './driving-bans/core.mjs';
import { evaluateThursdayGate } from './driving-bans/thursday-gate.mjs';
import { buildOperationalCoverage, hubOperationalReport } from './driving-bans/operational-coverage.mjs';
import { operationalWatchPlan } from '../../config/driving-ban-sources/operational-watch.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { publicationSlotFor, targetWeekDateFor } from '../../scripts/lib/next-publication.mjs';
import { isoWeekLabel } from '../../scripts/lib/week.mjs';

export const OPERATIONS_STATUS_SCHEMA = 'dajc-eu.operations-status/1';
const DAY = 86400000;
const month = m => ({ month: m.month, state: m.state, counts: m.counts, verified: m.verified, partial: m.partial, awaiting_official_publication: m.awaiting_official_publication, stale: m.stale, review_due: m.review_due });

export function drivingBansStatus(data, coverage, now) {
  const view = snapshot(structuredClone(data), coverage, now);
  const gate = evaluateThursdayGate(view, data, { runAt: now, slot: now });
  const known = t => Boolean(t) && Date.parse(t) <= now.getTime();
  const log = (data.review_log || []).filter(r => known(r.reviewed_at)).sort((a, b) => a.reviewed_at.localeCompare(b.reviewed_at));
  const lastFull = log.filter(r => r.full_registry_sweep).at(-1) || null;
  const last = log.at(-1) || null;
  const verified = view.jurisdictions.filter(j => j.coverage_complete);
  return {
    dataset_version: view.dataset_version,
    state: gate.result === 'FAIL' ? 'STALE' : gate.current_month.state,
    gate: { result: gate.result, reasons: gate.reasons, warnings: gate.warnings },
    current_month: month(gate.current_month),
    next_month: { ...month(gate.next_month), days_until_start: gate.next_month.days_until_start },
    following_month: { ...month(gate.following_month), days_until_boundary: gate.following_month.days_until_boundary, review_required_now: gate.following_month.due },
    verified_jurisdictions: verified.map(j => j.jurisdiction),
    verified_through: Object.fromEntries(verified.map(j => [j.jurisdiction, j.reviewed_span.to])),
    verified_rules: data.rules.filter(r => r.status === 'ACTIVE' && r.verification_state === 'PRIMARY_VERIFIED').length,
    upcoming_verified_events: view.upcoming_events.length,
    unknown_jurisdictions: view.jurisdictions.filter(j => j.ban_state === 'UNKNOWN').map(j => j.jurisdiction),
    source_unavailable: view.jurisdictions.filter(j => j.verification_state === 'SOURCE_UNAVAILABLE').map(j => j.jurisdiction),
    data_age: { oldest_jurisdiction_check: gate.sweep.oldest_jurisdiction_check, oldest_check_age_days: gate.sweep.oldest_check_age_days, max_age_days: gate.sweep.max_age_days, last_full_registry_sweep: lastFull ? { review_id: lastFull.review_id, reviewed_at: lastFull.reviewed_at, result: lastFull.sweep_result ?? null } : null },
    last_recorded_review: last ? { review_id: last.review_id, kind: last.kind, reviewed_at: last.reviewed_at } : null,
    outlook_metric: gate.outlook_metric.months,
    operational_coverage: hubOperationalReport(
      buildOperationalCoverage({ canonical: data, view, identities: coverage, watchPlan: operationalWatchPlan, monitorReport: loadTwoHourReport(), now }),
      loadTwoHourReport(),
    ),
    note: 'UNKNOWN and UNVERIFIED never mean "no ban". Verified events are published only within each jurisdiction\'s reviewed span.',
  };
}

function loadTwoHourReport() {
  const path = 'data/driving-bans-two-hour/latest.json';
  if (!existsSync(path)) return null;
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    return value?.schema_version === 1 && Array.isArray(value.results) ? value : null;
  } catch {
    return null;
  }
}

/** @param editions [{ targetWeek, slug, status, publishedAt: Date }] of the eu-oversize collection */
export function weeklyStatus(editions, now, { siteUrl = 'https://www.dajc.eu' } = {}) {
  const isPublic = e => e.status === 'published' && e.publishedAt.getTime() <= now.getTime();
  const weekly = editions.filter(e => /^\d{4}-W\d{2}$/.test(e.targetWeek || ''));
  const url = e => `${siteUrl}/news/eu-oversize/${e.slug}`;
  // The latest slot already due (a missed edition stays OVERDUE until it is published) and the next slot ahead.
  const slot = publicationSlotFor(now);
  const dueSlot = slot.getTime() <= now.getTime() ? slot : publicationSlotFor(new Date(slot.getTime() - 7 * DAY));
  const nextSlot = slot.getTime() > now.getTime() ? slot : publicationSlotFor(new Date(slot.getTime() + 7 * DAY));
  const describe = at => {
    const edition = isoWeekLabel(targetWeekDateFor(at));
    const entry = weekly.find(e => e.targetWeek === edition) || null;
    const due = at.getTime() <= now.getTime();
    const state = entry && isPublic(entry) ? 'PUBLISHED' : entry?.status === 'published' ? 'PREPARED_NOT_YET_PUBLIC' : due ? 'OVERDUE' : 'SCHEDULED';
    return { edition, publish_at: at.toISOString(), state, url: entry ? url(entry) : null, published_at: entry && isPublic(entry) ? entry.publishedAt.toISOString() : null, late_minutes: entry && isPublic(entry) ? Math.max(0, Math.round((entry.publishedAt.getTime() - at.getTime()) / 60000)) : null };
  };
  const last = weekly.filter(isPublic).sort((a, b) => a.targetWeek.localeCompare(b.targetWeek) || a.publishedAt - b.publishedAt).at(-1) || null;
  const latestDue = describe(dueSlot);
  return {
    latest_due_edition: latestDue,
    next_edition: describe(nextSlot),
    last_published: last ? { edition: last.targetWeek, url: url(last), published_at: last.publishedAt.toISOString(), age_days: Math.round((now.getTime() - last.publishedAt.getTime()) / DAY * 10) / 10 } : null,
    block: { state: 'NOT_OBSERVABLE_FROM_SITE', source: 'GitHub issue titled "[Weekly BLOCKED] ' + latestDue.edition + '" in vratadajcm-png/dajc-eu', note: 'Editorial block state and reason live in GitHub Issues/Actions; a missing article after publish_at is OVERDUE here.' },
    schedule: 'Fridays 13:00 Europe/Prague from 11 December 2026 (12:00 before); the article page is cached up to 120 s, this endpoint is not cached.',
  };
}

export function operationsStatus({ data, coverage, editions, ownerDecisions, now = new Date() }) {
  return {
    schema: OPERATIONS_STATUS_SCHEMA,
    generated_at: now.toISOString(),
    legal_review_performed: false,
    driving_bans: drivingBansStatus(data, coverage, now),
    weekly: weeklyStatus(editions, now),
    pending_owner_decisions: { as_of: ownerDecisions.as_of, items: ownerDecisions.items },
  };
}
