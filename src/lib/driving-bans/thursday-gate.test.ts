import { describe, expect, it } from 'vitest';
import { dajcEuropeCoverage as coverage } from '../../../config/europe-coverage.mjs';
import { canonicalDrivingBans } from '../../../config/driving-ban-calendars/runtime.mjs';
import { snapshot } from './core.mjs';
import { evaluateThursdayGate, lastScheduledSlot, maintainedJurisdictions, renderGateMarkdown } from './thursday-gate.mjs';

const CRON = '17 9 * * 4';
const gateAt = (run: string, opts: Record<string, unknown> = {}, data = canonicalDrivingBans) => {
  const runAt = new Date(run);
  const slot = lastScheduledSlot(CRON, runAt);
  return evaluateThursdayGate(snapshot(structuredClone(data), coverage, slot), data, { runAt, slot, ...opts });
};
const withChecks = (at: string) => { const d = structuredClone(canonicalDrivingBans); for (const j of d.jurisdictions) j.last_checked = at; return d; };

describe('scheduled slot', () => {
  it('maps a delayed run back to its Thursday slot, also across midnight and a month boundary', () => {
    expect(lastScheduledSlot(CRON, new Date('2026-12-10T09:17:00Z')).toISOString()).toBe('2026-12-10T09:17:00.000Z');
    expect(lastScheduledSlot(CRON, new Date('2026-12-10T13:02:00Z')).toISOString()).toBe('2026-12-10T09:17:00.000Z');
    expect(lastScheduledSlot(CRON, new Date('2027-01-01T01:30:00Z')).toISOString()).toBe('2026-12-31T09:17:00.000Z');
    // Before the slot on a Thursday the previous Thursday is the slot.
    expect(lastScheduledSlot(CRON, new Date('2026-12-10T09:16:00Z')).toISOString()).toBe('2026-12-03T09:17:00.000Z');
  });
  it('rejects schedules it cannot evaluate', () => {
    expect(() => lastScheduledSlot('*/5 * * * *', new Date())).toThrow();
    expect(() => lastScheduledSlot('17 9 1 * *', new Date())).toThrow();
  });
});

describe('Thursday gate: current and next month separately', () => {
  it('maintained jurisdictions are those with published verified bans', () => {
    const m = maintainedJurisdictions(canonicalDrivingBans);
    for (const code of ['AT', 'CH', 'CZ', 'DE', 'ES', 'FR', 'IT', 'PL']) expect(m.has(code)).toBe(true);
    expect(m.has('NL')).toBe(false);
  });

  it('10 Dec 2026 after a fresh sweep: December and January PARTIAL, January review due for ME only (WARN)', () => {
    const g = gateAt('2026-12-10T09:40:00Z', {}, withChecks('2026-12-10T06:00:00.000Z'));
    expect(g.current_month).toMatchObject({ month: '2026-12', state: 'PARTIAL' });
    expect(g.current_month.verified).toEqual(expect.arrayContaining(['CH', 'CZ', 'FR', 'HR', 'HU', 'IT', 'LI', 'LU', 'PL', 'SI', 'SK']));
    expect(g.next_month).toMatchObject({ month: '2027-01', state: 'PARTIAL', due: false, days_until_start: 22 });
    expect(g.next_month.awaiting_official_publication).toEqual(['AT', 'BG', 'ES', 'FR', 'IT']);
    expect(g.next_month.review_due).toEqual(['ME']);
    expect(g.result).toBe('WARN');
    expect(g.sweep.stale).toBe(false);
  });

  it('31 Dec 2026, last Thursday before January: an unreviewed January for a maintained jurisdiction fails', () => {
    const g = gateAt('2026-12-31T09:30:00Z', {}, withChecks('2026-12-31T06:00:00.000Z'));
    expect(g.next_month).toMatchObject({ month: '2027-01', state: 'STALE', due: true, stale: ['ME'] });
    expect(g.result).toBe('FAIL');
    expect(g.reasons.join()).toMatch(/NEXT_MONTH_NOT_REVIEWED_BEFORE_START 2027-01/);
  });

  it('a run delayed into 1 Jan 2027 still evaluates December/January of its 31 Dec slot', () => {
    const g = gateAt('2027-01-01T01:30:00Z', {}, withChecks('2026-12-31T06:00:00.000Z'));
    expect(g.evaluated_slot).toBe('2026-12-31T09:17:00.000Z');
    expect(g.current_month.month).toBe('2026-12');
    expect(g.next_month.month).toBe('2027-01');
    expect(g.delay_minutes).toBe(973);
  });

  it('7 Jan 2027: January is the current month; ME unreviewed makes it STALE, the verified nine stay VERIFIED', () => {
    const g = gateAt('2027-01-07T09:20:00Z', {}, withChecks('2027-01-07T06:00:00.000Z'));
    expect(g.current_month).toMatchObject({ month: '2027-01', state: 'STALE', stale: ['ME'] });
    expect(g.current_month.verified).toEqual(['CH', 'CZ', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK']);
    expect(g.next_month.month).toBe('2027-02');
  });

  it('a reviewed and complete registry passes; the outlook is a metric, not a condition', () => {
    const d = withChecks('2026-12-10T06:00:00.000Z');
    for (const j of d.jurisdictions) if (j.jurisdiction === 'ME') j.reviewed_through = '2027-02-28';
    const g = gateAt('2026-12-10T09:40:00Z', {}, d);
    expect(g.result).toBe('PASS');
    expect(g.outlook_metric.months.length).toBeGreaterThanOrEqual(12);
    expect(g.outlook_metric.months.slice(4).every((m: any) => m.verified === 0)).toBe(true);
  });

  it('sweep freshness: the least recently checked jurisdiction decides, and checks after the run are unknown', () => {
    const d = withChecks('2026-12-10T06:00:00.000Z');
    d.jurisdictions.find((j: any) => j.jurisdiction === 'UK')!.last_checked = '2026-11-30T06:00:00.000Z';
    expect(gateAt('2026-12-10T09:40:00Z', {}, d).reasons.join()).toMatch(/SWEEP_STALE: oldest jurisdiction check 10\.\d days old/);
    const future = gateAt('2026-12-03T09:40:00Z', {}, withChecks('2026-12-10T06:00:00.000Z'));
    expect(future.sweep.stale).toBe(true);
    expect(future.sweep.without_known_check).toHaveLength(50);
  });

  it('never presents unknown months as verified and renders a readable summary', () => {
    const g = gateAt('2026-12-10T09:40:00Z', {}, withChecks('2026-12-10T06:00:00.000Z'));
    expect(g.legal_review_performed).toBe(false);
    expect(g.current_month.counts.verified + g.current_month.counts.partial + g.current_month.counts.awaiting_official_publication + g.current_month.counts.unverified).toBe(50);
    expect(renderGateMarkdown(g)).toMatch(/\| 2027-01 \| \*\*PARTIAL\*\* \|/);
  });
});
