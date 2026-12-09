// Regressions from the December 2026 Weekly audit
// (docs/AUDIT_DRIVING_BANS_WEEKLY_2026-12-07.md): retained rejection archives
// falsely blocked the watchdog, the W50 merge failed while GitHub had not yet
// created the required checks, and the release slot moves to 13:00 Prague.
import { describe, expect, it } from 'vitest';
import { classifyEditionPulls, editionWeekOf, isArchivedRejection, unresolvedEditionPulls } from '../publish-gate.mjs';
import { protectedMergeState } from '../publication-approval.mjs';
import { readRequiredChecks, runProtectedMerge } from '../../merge-reviewed-weekly.mjs';
import { formatNextPublicationLabel, publicationHourFor, pragueReleaseInstant, publicationSlotFor } from '../next-publication.mjs';
import { readablePragueInstant } from '../render-article.mjs';
import { parseNextEditionDate } from '../../../src/config/news.ts';

const archive = (n, week, extra = {}) => ({
  url: `https://github.com/o/r/pull/${n}`,
  headRefName: `automation/weekly-${week}-retry-${n}`,
  isDraft: true,
  body: 'Editorial status: REJECTED_BY_CLAUDE\n<!-- DAJC_WEEKLY_STATE:EDITORIAL_REJECTED -->',
  ...extra,
});

describe('retained rejection archives never block a new edition', () => {
  // The eight real archives open on 7 December 2026 (#139 ... #158).
  const archives = [
    archive(139, '2026-w48'), archive(145, '2026-w49'), archive(147, '2026-w49'), archive(149, '2026-w50'),
    archive(152, '2026-w50'), archive(154, '2026-w50'), archive(155, '2026-w50'), archive(158, '2026-w51'),
  ];

  it('parses edition weeks from publication branches only', () => {
    expect(editionWeekOf('automation/weekly-2026-w50')).toBe('2026-W50');
    expect(editionWeekOf('automation/weekly-2026-w50-retry-123-1')).toBe('2026-W50');
    expect(editionWeekOf('automation/weekly-2026-w500')).toBeNull();
    expect(editionWeekOf('claude/feature')).toBeNull();
  });

  it('treats only draft PRs with a rejection marker and no approval as archives', () => {
    expect(isArchivedRejection(archives[0])).toBe(true);
    expect(isArchivedRejection({ ...archives[0], isDraft: false })).toBe(false);
    expect(isArchivedRejection({ ...archives[0], body: 'pending review' })).toBe(false);
    expect(isArchivedRejection({ ...archives[0], body: `${archives[0].body}\n<!-- DAJC_WEEKLY_STATE:EDITORIAL_APPROVED -->` })).toBe(false);
  });

  it('reports no stale PRs for W51 when only archives are open', () => {
    const { stale, archived } = classifyEditionPulls(archives, { branch: 'automation/weekly-2026-w51', targetWeek: '2026-W51' });
    expect(stale).toEqual([]);
    expect(archived.map(p => p.url)).toHaveLength(7); // W48-W50, the W51 archive is the target week
  });

  it('still reports a real unmerged edition of a past week', () => {
    const real = { url: 'https://github.com/o/r/pull/160', headRefName: 'automation/weekly-2026-w50', isDraft: false, body: '<!-- DAJC_WEEKLY_STATE:EDITORIAL_APPROVED -->' };
    const { stale } = classifyEditionPulls([...archives, real], { branch: 'automation/weekly-2026-w51', targetWeek: '2026-W51' });
    expect(stale.map(p => p.url)).toEqual([real.url]);
  });

  it('lets the watchdog verify a published edition despite archives up to its week', () => {
    const { unresolved, archived } = unresolvedEditionPulls(archives, '2026-W51');
    expect(unresolved).toEqual([]);
    expect(archived).toHaveLength(8);
  });
});

const head = 'a'.repeat(40);
const approvedPr = () => ({ headRefOid: head, baseRefName: 'main', state: 'OPEN', isDraft: false, body: '<!-- DAJC_WEEKLY_STATE:EDITORIAL_APPROVED -->', statusCheckRollup: [] });
const pass = name => ({ name, bucket: 'pass' });

describe('protected merge waits for GitHub to create required checks', () => {
  it('is pending, not blocked, while checks are being created within the grace period', () => {
    expect(protectedMergeState(approvedPr(), [], head, { awaitCheckCreation: true }).status).toBe('pending');
    expect(protectedMergeState(approvedPr(), [pass('application-validate')], head, { awaitCheckCreation: true }).status).toBe('pending');
  });

  it('refuses an unprotected merge after the grace period', () => {
    expect(protectedMergeState(approvedPr(), [], head).status).toBe('blocked');
    expect(protectedMergeState(approvedPr(), [pass('application-validate')], head).status).toBe('blocked');
  });

  it('never relaxes identity, approval or failure checks during the grace period', () => {
    expect(protectedMergeState({ ...approvedPr(), headRefOid: 'b'.repeat(40) }, [], head, { awaitCheckCreation: true }).status).toBe('blocked');
    expect(protectedMergeState({ ...approvedPr(), isDraft: true }, [], head, { awaitCheckCreation: true }).status).toBe('blocked');
    expect(protectedMergeState(approvedPr(), [pass('application-validate'), { name: 'news-validate', bucket: 'fail' }], head, { awaitCheckCreation: true }).status).toBe('blocked');
  });

  it('reads pending JSON from exit code 8 and "no checks reported" as not yet created', () => {
    const fail = (stdout, stderr) => () => { throw Object.assign(new Error('gh failed'), { stdout, stderr }); };
    expect(readRequiredChecks(fail('[{"name":"news-validate","bucket":"pending"}]', ''), 'u')).toEqual({ checks: [{ name: 'news-validate', bucket: 'pending' }], reported: true });
    expect(readRequiredChecks(fail('', 'no required checks reported on the \'automation/weekly-2026-w50\' branch'), 'u')).toEqual({ checks: [], reported: false });
    expect(() => readRequiredChecks(fail('', 'HTTP 502'), 'u')).toThrow('Cannot read main required checks');
  });

  const prUrl = 'https://github.com/o/r/pull/163';
  function ghSimulation(sequence) {
    const calls = [];
    let poll = -1;
    const run = args => {
      calls.push(args);
      if (args[1] === 'view') { poll++; return JSON.stringify(approvedPr()); }
      if (args[1] === 'checks') {
        const step = sequence[Math.min(poll, sequence.length - 1)];
        if (step === 'none') throw Object.assign(new Error('exit 1'), { stdout: '', stderr: 'no required checks reported' });
        return JSON.stringify(step);
      }
      if (args[1] === 'merge') return '';
      throw new Error(`unexpected gh ${args.join(' ')}`);
    };
    return { run, calls };
  }

  it('replays the W50 race: checks appear late, then pass, then an exact-head merge', async () => {
    const { run, calls } = ghSimulation(['none', 'none', [{ name: 'application-validate', bucket: 'pending' }],
      [pass('application-validate'), { name: 'news-validate', bucket: 'pending' }], [pass('application-validate'), pass('news-validate')]]);
    let now = 0;
    const result = await runProtectedMerge({ prUrl, expectedHead: head, run, sleep: async ms => { now += ms; }, clock: () => now, log: () => {} });
    expect(result).toEqual({ merged: true, attempts: 5 });
    const merge = calls.find(c => c[1] === 'merge');
    expect(merge).toEqual(['pr', 'merge', prUrl, '--squash', '--match-head-commit', head]);
    expect(calls.flat()).not.toContain('--admin');
  });

  it('blocks when required checks are never created', async () => {
    const { run, calls } = ghSimulation(['none']);
    let now = 0;
    await expect(runProtectedMerge({ prUrl, expectedHead: head, run, sleep: async ms => { now += ms; }, clock: () => now, log: () => {} }))
      .rejects.toThrow('No required branch checks found');
    expect(calls.some(c => c[1] === 'merge')).toBe(false);
  });

  it('stops on a failed required check and never merges', async () => {
    const { run, calls } = ghSimulation([[pass('application-validate'), { name: 'news-validate', bucket: 'fail' }]]);
    await expect(runProtectedMerge({ prUrl, expectedHead: head, run, sleep: async () => {}, clock: () => 0, log: () => {} })).rejects.toThrow(/failed/i);
    expect(calls.some(c => c[1] === 'merge')).toBe(false);
  });

  it('times out instead of merging while checks stay pending', async () => {
    const { run, calls } = ghSimulation([[pass('application-validate'), { name: 'news-validate', bucket: 'pending' }]]);
    await expect(runProtectedMerge({ prUrl, expectedHead: head, run, attempts: 3, sleep: async () => {}, clock: () => 0, log: () => {} })).rejects.toThrow('timed out');
    expect(calls.some(c => c[1] === 'merge')).toBe(false);
  });
});

describe('Friday 13:00 Europe/Prague release from 11 December 2026', () => {
  it('keeps historical 12:00 slots and uses 13:00 from the cutover', () => {
    expect(publicationHourFor(2026, 12, 4)).toBe(12);
    expect(publicationHourFor(2026, 12, 11)).toBe(13);
    expect(pragueReleaseInstant(2026, 12, 4).toISOString()).toBe('2026-12-04T11:00:00.000Z');
    expect(pragueReleaseInstant(2026, 12, 11).toISOString()).toBe('2026-12-11T12:00:00.000Z');
    expect(pragueReleaseInstant(2027, 7, 2).toISOString()).toBe('2027-07-02T11:00:00.000Z'); // 13:00 CEST
  });

  it('targets W51 for Friday 11 December at 13:00 CET', () => {
    expect(publicationSlotFor(new Date('2026-12-08T09:00:00Z')).toISOString()).toBe('2026-12-11T12:00:00.000Z');
    expect(formatNextPublicationLabel(new Date('2026-12-11T12:00:00Z'))).toContain('18 December 2026 at 13:00 CET');
  });

  it('reads both the old 12:00 and the new 13:00 announcements', () => {
    expect(parseNextEditionDate('## Next EU Oversize Weekly\n\nFriday, 11 December 2026 at 12:00 CET.\n')?.toISOString()).toBe('2026-12-11T11:00:00.000Z');
    expect(parseNextEditionDate('## Next EU Oversize Weekly\n\nFriday, 18 December 2026 at 13:00 CET.\n')?.toISOString()).toBe('2026-12-18T12:00:00.000Z');
    expect(parseNextEditionDate('## Next EU Oversize Weekly\n\nFriday, 2 July 2027 at 13:00 CEST.\n')?.toISOString()).toBe('2027-07-02T11:00:00.000Z');
  });

  it('tells readers the real scheduled time of a late edition', () => {
    expect(readablePragueInstant('2026-12-11T12:00:00Z')).toBe('Friday, 11 December 2026 at 13:00 CET');
    expect(readablePragueInstant('2026-12-04T11:00:00Z')).toBe('Friday, 4 December 2026 at 12:00 CET');
  });
});
