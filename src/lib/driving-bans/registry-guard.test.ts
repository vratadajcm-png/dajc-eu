import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkRegistryWrite, evaluateWriterLock } from './registry-guard.mjs';

const raw = readFileSync(new URL('../../../data/driving-bans/canonical.json', import.meta.url), 'utf8');
const head = JSON.parse(raw);
const ser = (d: unknown) => JSON.stringify(d, null, 1) + '\n';
const withNewReview = (d: any, id: string, version: string) => { const c = structuredClone(d); c.dataset_version = version; c.review_log.push({ review_id: id, kind: 'TARGETED_PRIMARY_REVIEW', full_registry_sweep: false, reviewed_at: '2026-12-09T08:00:00.000Z' }); return c; };

describe('registry write guard (CI)', () => {
  it('passes an unchanged registry and a proper append-only write', () => {
    expect(checkRegistryWrite(raw, raw)).toMatchObject({ changed: false, ok: true });
    const r = checkRegistryWrite(raw, ser(withNewReview(head, '2026-12-09.r11-test', '2026-12-09.r11-test.geo50')));
    expect(r).toMatchObject({ changed: true, ok: true, added_reviews: ['2026-12-09.r11-test'] });
  });

  it('rejects a stale base: a PR prepared before another registry write was merged', () => {
    const merged = withNewReview(head, '2026-12-09.r11-a', '2026-12-09.r11-a.geo50');
    const stale = withNewReview(head, '2026-12-09.r11-b', '2026-12-09.r11-b.geo50');
    const r = checkRegistryWrite(ser(merged), ser(stale));
    expect(r.ok).toBe(false);
    expect(r.errors.join()).toMatch(/REVIEW_HISTORY_LOST_OR_STALE_BASE: 2026-12-09\.r11-a/);
  });

  it('rejects a write without a version bump, without a review entry, a replay and rewritten history', () => {
    const noBump = structuredClone(head); noBump.rules[0].notes = 'x';
    expect(checkRegistryWrite(raw, ser(noBump)).errors.join()).toMatch(/DATASET_VERSION_NOT_BUMPED.*NO_REVIEW_LOG_ENTRY|NO_REVIEW_LOG_ENTRY/);
    const replay = structuredClone(head); replay.dataset_version = 'x.geo50'; replay.review_log.push(structuredClone(replay.review_log.at(-1)));
    expect(checkRegistryWrite(raw, ser(replay)).errors.join()).toMatch(/REVIEW_ID_INVALID_OR_DUPLICATE/);
    const rewritten = withNewReview(head, 'n', 'n.geo50'); rewritten.review_log[0].reviewed_at = '2026-01-01T00:00:00.000Z';
    expect(checkRegistryWrite(raw, ser(rewritten)).errors.join()).toMatch(/REVIEW_HISTORY_REWRITTEN/);
  });

  it('warns when evidence sources disappear', () => {
    const c = withNewReview(head, 'n2', 'n2.geo50'); const removed = c.sources.pop().source_id;
    expect(checkRegistryWrite(raw, ser(c)).warnings.join()).toContain(removed);
  });
});

describe('writer lock with expiry of abandoned drafts', () => {
  const now = new Date('2026-12-08T01:00:00Z');
  const pr = (number: number, draft: boolean, last: string, changes = true) => ({ number, draft, title: `#${number}`, url: `u${number}`, changes_registry: changes, last_commit_at: last });
  it('an abandoned draft (no commit for over 72 h) no longer blocks writes and is reported', () => {
    const lock = evaluateWriterLock([pr(156, true, '2026-11-29T06:33:31Z')], { now });
    expect(lock.state).toBe('FREE');
    expect(lock.expired).toMatchObject([{ number: 156, reason: 'DRAFT_INACTIVE_OVER_72H' }]);
  });
  it('an active draft and any ready-for-review registry PR hold the lock; PRs not touching the registry never do', () => {
    expect(evaluateWriterLock([pr(1, true, '2026-12-07T12:00:00Z')], { now }).state).toBe('HELD');
    expect(evaluateWriterLock([pr(2, false, '2026-10-01T00:00:00Z')], { now }).state).toBe('HELD');
    expect(evaluateWriterLock([pr(3, false, '2026-12-07T00:00:00Z', false)], { now }).state).toBe('FREE');
  });
  it('the writer itself is ignored; an unknown commit time never expires a ready PR', () => {
    expect(evaluateWriterLock([pr(165, true, '2026-12-08T00:00:00Z')], { now, self: 165 })).toMatchObject({ state: 'FREE', ignored: [165] });
    expect(evaluateWriterLock([{ ...pr(4, false, ''), last_commit_at: null }], { now }).state).toBe('HELD');
  });
});
