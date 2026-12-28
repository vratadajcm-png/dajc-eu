import { describe, expect, it } from 'vitest';
import { canonicalDrivingBans } from '../../../config/driving-ban-calendars/runtime.mjs';
import { dajcEuropeCoverage } from '../../../config/europe-coverage.mjs';
import ownerDecisions from '../../../config/operations-owner-decisions.json';
import { operationsStatus, weeklyStatus, OPERATIONS_STATUS_SCHEMA } from '../operations-status.mjs';

const ed = (week: string, at: string, status = 'published') => ({ targetWeek: week, slug: `eu-oversize-weekly-${week.toLowerCase()}`, status, publishedAt: new Date(at) });
const W50 = ed('2026-W50', '2026-12-05T15:46:11.020Z');
const W51 = ed('2026-W51', '2026-12-11T12:00:00Z');

describe('Operations Hub status (contract dajc-eu.operations-status/1)', () => {
  it('reports real Driving Bans states for the current and the next month', () => {
    const s = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions: [W50], ownerDecisions, now: new Date('2026-12-08T10:00:00Z') });
    expect(s.schema).toBe(OPERATIONS_STATUS_SCHEMA);
    expect(s.legal_review_performed).toBe(false);
    const d = s.driving_bans;
    expect(d.dataset_version).toBe('2026-12-28.r12-hu-766-urgent.geo50');
    expect(d.current_month).toMatchObject({ month: '2026-12', state: 'PARTIAL' });
    expect(d.next_month).toMatchObject({ month: '2027-01', state: 'PARTIAL', review_due: [] });
    expect(d.verified_jurisdictions).toEqual(['CH', 'CZ', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK']);
    expect(d.verified_through.CZ).toBe('2027-02-28');
    expect(d.data_age.last_full_registry_sweep).toMatchObject({ review_id: '2026-12-03.thursday-sweep', result: 'PARTIAL' });
    expect(d.last_recorded_review).toMatchObject({ review_id: '2026-12-08.r10-jan-feb-2027' });
    expect(d.unknown_jurisdictions.length).toBeGreaterThan(0);
    expect(d.operational_coverage.geographic_coverage.tracked).toBe(50);
    expect(d.operational_coverage.complete).toBe(false);
    expect(d.operational_coverage.operational_state).not.toBe('COMPLETE');
    expect(d.operational_coverage.partial_reasons.limit).toBe(35);
    expect(s.pending_owner_decisions.items.map((i: any) => i.id)).toContain('merge-driving-bans-r10');
  });

  it('the 10 Dec 2026 Thursday sweep counts only from its own time and never refreshes verification', () => {
    const before = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions: [W50], ownerDecisions, now: new Date('2026-12-10T05:00:00Z') });
    expect(before.driving_bans.data_age.last_full_registry_sweep).toMatchObject({ review_id: '2026-12-03.thursday-sweep' });
    const after = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions: [W50], ownerDecisions, now: new Date('2026-12-10T10:00:00Z') });
    expect(after.driving_bans.data_age.last_full_registry_sweep).toMatchObject({ review_id: '2026-12-10.r11-thursday-sweep', result: 'PARTIAL' });
    expect(after.driving_bans.verified_jurisdictions).toEqual(['CH', 'CZ', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK']);
    expect(after.driving_bans.verified_through.CZ).toBe('2027-02-28');
  });

  it('a stale registry is reported as STALE, never as verified', () => {
    const s = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions: [], ownerDecisions, now: new Date('2027-01-07T10:00:00Z') });
    expect(s.driving_bans.state).toBe('STALE');
    expect(s.driving_bans.gate.result).toBe('FAIL');
  });

  it('Weekly: the next slot is SCHEDULED or PREPARED, the latest due slot PUBLISHED or OVERDUE', () => {
    const tue = weeklyStatus([W50], new Date('2026-12-08T10:00:00Z'));
    expect(tue.latest_due_edition).toMatchObject({ edition: '2026-W50', state: 'PUBLISHED', late_minutes: 1726 });
    expect(tue.next_edition).toMatchObject({ edition: '2026-W51', publish_at: '2026-12-11T12:00:00.000Z', state: 'SCHEDULED' });
    expect(weeklyStatus([W50, W51], new Date('2026-12-10T10:00:00Z')).next_edition.state).toBe('PREPARED_NOT_YET_PUBLIC');
    const fri = weeklyStatus([W50, W51], new Date('2026-12-11T12:05:00Z'));
    expect(fri.latest_due_edition).toMatchObject({ edition: '2026-W51', state: 'PUBLISHED', late_minutes: 0, url: 'https://www.dajc.eu/news/eu-oversize/eu-oversize-weekly-2026-w51' });
    expect(fri.next_edition.edition).toBe('2026-W52');
    // A missed W51 stays OVERDUE on the following Monday instead of disappearing behind W52.
    const mon = weeklyStatus([W50, ed('2026-W51', '2026-12-11T12:00:00Z', 'draft')], new Date('2026-12-14T08:00:00Z'));
    expect(mon.latest_due_edition).toMatchObject({ edition: '2026-W51', state: 'OVERDUE' });
    expect(mon.next_edition).toMatchObject({ edition: '2026-W52', state: 'SCHEDULED' });
    expect(mon.last_published).toMatchObject({ edition: '2026-W50' });
    expect(mon.block.source).toContain('[Weekly BLOCKED] 2026-W51');
  });
});
