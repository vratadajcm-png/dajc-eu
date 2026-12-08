import { describe, expect, it } from 'vitest';
import { canonicalDrivingBans } from '../../../config/driving-ban-calendars/runtime.mjs';
import { dajcEuropeCoverage } from '../../../config/europe-coverage.mjs';
import ownerDecisions from '../../../config/operations-owner-decisions.json';
import { operationsStatus, weeklyStatus, OPERATIONS_STATUS_SCHEMA } from '../operations-status.mjs';

const ed = (week: string, at: string, status = 'published') => ({ targetWeek: week, slug: `eu-oversize-weekly-${week.toLowerCase()}`, status, publishedAt: new Date(at) });
const W50 = ed('2026-W50', '2026-12-05T15:46:11.020Z');

describe('Operations Hub status (contract dajc-eu.operations-status/1)', () => {
  it('reports real Driving Bans states for the current and the next month', () => {
    const s = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions: [W50], ownerDecisions, now: new Date('2026-12-08T10:00:00Z') });
    expect(s.schema).toBe(OPERATIONS_STATUS_SCHEMA);
    expect(s.legal_review_performed).toBe(false);
    const d = s.driving_bans;
    expect(d.dataset_version).toBe('2026-12-08.r10-jan-feb-2027.geo50');
    expect(d.current_month).toMatchObject({ month: '2026-12', state: 'PARTIAL' });
    expect(d.next_month).toMatchObject({ month: '2027-01', state: 'PARTIAL', review_due: ['ME'] });
    expect(d.verified_jurisdictions).toEqual(['CH', 'CZ', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK']);
    expect(d.verified_through.CZ).toBe('2027-02-28');
    expect(d.data_age.last_full_registry_sweep).toMatchObject({ review_id: '2026-12-03.thursday-sweep', result: 'PARTIAL' });
    expect(d.last_recorded_review).toMatchObject({ review_id: '2026-12-08.r10-jan-feb-2027' });
    expect(d.unknown_jurisdictions.length).toBeGreaterThan(0);
    expect(s.pending_owner_decisions.items.map((i: any) => i.id)).toContain('merge-driving-bans-r10');
  });

  it('a stale registry is reported as STALE, never as verified', () => {
    const s = operationsStatus({ data: canonicalDrivingBans, coverage: dajcEuropeCoverage, editions: [], ownerDecisions, now: new Date('2027-01-07T10:00:00Z') });
    expect(s.driving_bans.state).toBe('STALE');
    expect(s.driving_bans.gate.result).toBe('FAIL');
  });

  it('Weekly states: scheduled, prepared, published (with lateness) and overdue around the Friday 13:00 slot', () => {
    expect(weeklyStatus([W50], new Date('2026-12-08T10:00:00Z')).current_edition).toMatchObject({ edition: '2026-W51', publish_at: '2026-12-11T12:00:00.000Z', state: 'SCHEDULED' });
    expect(weeklyStatus([W50, ed('2026-W51', '2026-12-11T12:00:00Z')], new Date('2026-12-10T10:00:00Z')).current_edition.state).toBe('PREPARED_NOT_YET_PUBLIC');
    const published = weeklyStatus([W50, ed('2026-W51', '2026-12-11T12:00:00Z')], new Date('2026-12-11T12:05:00Z'));
    expect(published.current_edition).toMatchObject({ state: 'PUBLISHED', late_minutes: 0, url: 'https://www.dajc.eu/news/eu-oversize/eu-oversize-weekly-2026-w51' });
    expect(published.last_published).toMatchObject({ edition: '2026-W51' });
    const overdue = weeklyStatus([W50, ed('2026-W51', '2026-12-11T12:00:00Z', 'draft')], new Date('2026-12-12T08:00:00Z'));
    expect(overdue.current_edition.state).toBe('OVERDUE');
    expect(overdue.last_published).toMatchObject({ edition: '2026-W50' });
    expect(overdue.block.state).toBe('NOT_OBSERVABLE_FROM_SITE');
  });
});
