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
  const dec = { from: '2026-12-01', to: '2026-12-31' };
  it('maintained = verified rules still legally valid in the month, PRIMARY_VERIFIED jurisdictions or verified NO_BAN', () => {
    const m = maintainedJurisdictions(canonicalDrivingBans, dec);
    for (const code of ['AT', 'CH', 'CZ', 'DE', 'ES', 'FR', 'IT', 'PL']) expect(m.has(code)).toBe(true);
    expect(m.has('NL')).toBe(false);
    // Montenegro's verified rules are seasonal and ended in autumn 2026: nothing is published, nothing is maintained.
    expect(m.has('ME')).toBe(false);
    const d = structuredClone(canonicalDrivingBans);
    d.jurisdictions.find((j: any) => j.jurisdiction === 'NL').verification_state = 'PRIMARY_VERIFIED';
    expect(maintainedJurisdictions(d, dec).has('NL')).toBe(true);
  });

  it('10 Dec 2026 after a fresh sweep: December and January PARTIAL, January awaits FR IT ES BG; AT Lueg 2027 is encoded (PASS)', () => {
    const g = gateAt('2026-12-10T09:40:00Z', {}, withChecks('2026-12-10T06:00:00.000Z'));
    expect(g.current_month).toMatchObject({ month: '2026-12', state: 'PARTIAL' });
    expect(g.current_month.verified).toEqual(expect.arrayContaining(['CH', 'CZ', 'FR', 'HR', 'HU', 'IT', 'LI', 'LU', 'PL', 'SI', 'SK']));
    expect(g.next_month).toMatchObject({ month: '2027-01', state: 'PARTIAL', days_until_start: 22, stale: [] });
    expect(g.next_month.awaiting_official_publication).toEqual(['BG', 'ES', 'FR', 'IT']);
    expect(g.following_month).toMatchObject({ month: '2027-02', state: 'PARTIAL', days_until_boundary: 22, due: false, warn: false, stale: [] });
    expect(g.result).toBe('PASS');
    expect(g.sweep.stale).toBe(false);
  });

  it('21 Jan 2027: from 1 Feb the public horizon reaches March, which is not reviewed yet: WARN', () => {
    const g = gateAt('2027-01-21T09:40:00Z', {}, withChecks('2027-01-21T06:00:00.000Z'));
    expect(g.next_month).toMatchObject({ month: '2027-02', stale: [] });
    expect(g.following_month).toMatchObject({ month: '2027-03', days_until_boundary: 11, due: false, warn: true });
    expect(g.following_month.review_due).toEqual(expect.arrayContaining(['CH', 'CZ', 'DE', 'PL', 'PT', 'SK']));
    expect(g.warnings.join()).toMatch(/FOLLOWING_MONTH_REVIEW_DUE 2027-03/);
    expect(g.result).toBe('WARN');
  });

  it('28 Jan 2027, last Thursday before 1 Feb: an unreviewed March fails before the verified nine drop', () => {
    const g = gateAt('2027-01-28T09:30:00Z', {}, withChecks('2027-01-28T06:00:00.000Z'));
    expect(g.following_month).toMatchObject({ month: '2027-03', state: 'STALE', due: true });
    expect(g.following_month.stale).toEqual(expect.arrayContaining(['CH', 'CZ', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK']));
    expect(g.result).toBe('FAIL');
    expect(g.reasons.join()).toMatch(/FOLLOWING_MONTH_NOT_REVIEWED_BEFORE_BOUNDARY 2027-03/);
  });

  it('4 Feb 2027: March is inside the public horizon; unreviewed it is already an outage (FAIL)', () => {
    const g = gateAt('2027-02-04T09:30:00Z', {}, withChecks('2027-02-04T06:00:00.000Z'));
    expect(g.next_month).toMatchObject({ month: '2027-03', state: 'STALE' });
    expect(g.reasons.join()).toMatch(/NEXT_MONTH_NOT_REVIEWED 2027-03/);
    expect(g.result).toBe('FAIL');
  });

  it('a gate that does not fail never lets a verified jurisdiction drop at a month boundary before the next run', { timeout: 30_000 }, () => {
    const verifiedAt = (at: string) => new Set(snapshot(structuredClone(canonicalDrivingBans), coverage, new Date(at)).jurisdictions.filter((j: any) => j.verification_state === 'PRIMARY_VERIFIED').map((j: any) => j.jurisdiction));
    const failedBeforeDrop: string[] = [];
    for (const day of ['2026-12-24', '2026-12-31', '2027-01-28']) {
      const g = gateAt(`${day}T09:40:00Z`, {}, withChecks(`${day}T06:00:00.000Z`));
      const before = verifiedAt(`${day}T09:40:00Z`), after = verifiedAt(`${g.next_month.from}T12:00:00Z`);
      const dropped = [...before].filter(code => !after.has(code));
      if (dropped.length) { expect(g.result).toBe('FAIL'); failedBeforeDrop.push(day); }
      else expect(g.result).not.toBe('FAIL');
    }
    // On the real r10 data the only such boundary is 1 Feb 2027 (March not yet reviewed).
    expect(failedBeforeDrop).toEqual(['2027-01-28']);
  });

  it('a run delayed into 1 Jan 2027 still evaluates December/January of its 31 Dec slot', () => {
    const g = gateAt('2027-01-01T01:30:00Z', {}, withChecks('2026-12-31T06:00:00.000Z'));
    expect(g.evaluated_slot).toBe('2026-12-31T09:17:00.000Z');
    expect(g.current_month.month).toBe('2026-12');
    expect(g.next_month.month).toBe('2027-01');
    expect(g.delay_minutes).toBe(973);
    expect(g.result).toBe('PASS');
  });

  it('7 Jan 2027: an unreviewed current month of a jurisdiction with published bans is STALE; the others stay VERIFIED', () => {
    const d = withChecks('2027-01-07T06:00:00.000Z');
    d.jurisdictions.find((j: any) => j.jurisdiction === 'CZ').reviewed_through = '2026-12-31';
    const g = gateAt('2027-01-07T09:20:00Z', {}, d);
    expect(g.current_month).toMatchObject({ month: '2027-01', state: 'STALE', stale: ['CZ'] });
    expect(g.current_month.verified).toEqual(['CH', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK']);
    expect(g.result).toBe('FAIL');
  });

  it('the outlook is a metric, not a condition', () => {
    const g = gateAt('2026-12-10T09:40:00Z', {}, withChecks('2026-12-10T06:00:00.000Z'));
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
