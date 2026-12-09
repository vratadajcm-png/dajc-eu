// Explicit publish gate for the Friday workflow's commit step (invoked via
// scripts/publish-gate-commit.mjs). Pure decision function - unit tested in
// scripts/lib/__tests__/publish-gate.test.mjs - kept separate from the git
// plumbing so "did we actually publish an article this run" never again
// gets decided implicitly by whatever happened to be staged.
//
// This exists because the first live run committed with the message
// "content: publish EU Oversize Weekly 2026-W34" even though
// generate-weekly-article.mjs had aborted before writing any article - the
// commit only contained the routine data/oversize refresh, but the old
// inline `git add data/oversize src/content/news/eu-oversize && git commit`
// step couldn't tell the difference. articleAdded here must reflect a real,
// new file under src/content/news/eu-oversize - a data-only change must
// never produce a "publish" commit message.

const ARTICLE_FILENAME_PATTERN = /^eu-oversize-weekly-(?:preview-)?(\d{4})-w(\d{2})\.md$/i;

export function publicationBranchFor(week, { preview = false, correction = false } = {}) {
  if (!/^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/.test(week || '')) throw new Error('Invalid publication week');
  return `automation/weekly-${week.toLowerCase()}${preview ? '-preview' : ''}${correction ? '-correction' : ''}`;
}

/**
 * A second, distinct incident (fixed alongside the one above): even after
 * articleAdded/dataChanged were correctly distinguished, the commit message
 * for a real publish still used `isoWeekLabel(new Date())` - the week the
 * DATA was collected in - instead of the week the just-published article is
 * actually about (always 7 days later). A W35 article was committed as
 * "...2026-W34". The week must come from the article's own filename, not be
 * recomputed independently.
 *
 * @param {string} statusOutput - raw `git status --porcelain
 *   --untracked-files=all -- src/content/news/eu-oversize` output.
 * @returns {{ ok: true, week: string, filename: string } | { ok: false, reason: string }}
 */
export function extractArticleWeekFromStatus(statusOutput) {
  const filenames = (statusOutput || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line.slice(3).trim().split(/[/\\]/).pop());

  const matches = filenames
    .map((filename) => ({ filename, match: filename.match(ARTICLE_FILENAME_PATTERN) }))
    .filter((entry) => entry.match);

  if (matches.length === 0) {
    return { ok: false, reason: `no file matching eu-oversize-weekly-YYYY-wNN.md found among changed paths: ${filenames.join(', ') || '(none)'}` };
  }
  if (matches.length > 1) {
    return { ok: false, reason: `ambiguous - more than one article file changed: ${matches.map((m) => m.filename).join(', ')}` };
  }

  const [, year, week] = matches[0].match;
  return { ok: true, week: `${year}-W${week}`, filename: matches[0].filename };
}

/**
 * Whether the article change in `git status --porcelain` output replaces an
 * existing (tracked) file rather than adding a new one - a manual correction.
 */
export function isArticleReplacement(statusOutput) {
  return (statusOutput || '')
    .split('\n')
    .filter((line) => ARTICLE_FILENAME_PATTERN.test(line.slice(3).trim().split(/[/\\]/).pop() || ''))
    .some((line) => /M/.test(line.slice(0, 2)));
}

export function decidePublishCommit({ articleAdded, articleReplaced = false, dataChanged, week }) {
  if (articleAdded) {
    return {
      commit: true,
      addPaths: ['data/oversize', 'src/content/news/eu-oversize'],
      message: articleReplaced
        ? `content: replace EU Oversize Weekly ${week} with corrected edition`
        : `content: publish EU Oversize Weekly ${week}`,
    };
  }
  if (dataChanged) {
    return {
      commit: true,
      addPaths: ['data/oversize'],
      message: 'data: refresh oversize findings (no article published this run)',
    };
  }
  return { commit: false, addPaths: [], message: null };
}

/**
 * Cited sources that are not official authorities. Since 24 October 2026
 * (owner decision: the Weekly publishes autonomously every Friday) they no
 * longer block release; Claude's source-by-source approval of every claim
 * against the publisher's own page is the gate. They are listed in the run
 * summary so a human can see which reports rest on trade press.
 * @param {string} articleMarkdown
 * @param {(url: string) => string} tierOf - source-policy.sourceTier
 * @returns {string[]} cited source URLs that are not official
 */
export function nonOfficialSources(articleMarkdown, tierOf) {
  const frontmatter = String(articleMarkdown || '').match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] || '';
  const urls = [...frontmatter.matchAll(/^\s+url:\s*"([^"]+)"\s*$/gm)].map((match) => match[1]);
  return urls.filter((url) => tierOf(url) !== 'official');
}

const ARCHIVE_STATE = /<!-- DAJC_WEEKLY_STATE:(?:EDITORIAL_REJECTED|BLOCKED) -->|Editorial status: REJECTED_BY_CLAUDE/;
const EDITION_HEAD = /^automation\/weekly-(\d{4})-w(\d{2})(?:-|$)/;

/** ISO week (`2026-W47`) of an automation edition branch, or null. */
export function editionWeekOf(headRefName) {
  const match = String(headRefName || '').match(EDITION_HEAD);
  return match ? `${match[1]}-W${match[2]}` : null;
}

/**
 * A retained audit of a rejected/blocked draft: a GitHub draft PR whose body
 * carries the rejection state and that is not also marked approved. Such a PR
 * deliberately stays open as evidence (docs/WEEKLY_W47_EDITORIAL_AUDIT.md) and
 * is not an unresolved publication. A non-draft or approved PR never counts as
 * an archive, so a real pending edition can never hide behind this rule.
 */
export function isArchivedRejection(pull) {
  const body = String(pull?.body || '');
  return pull?.isDraft === true && ARCHIVE_STATE.test(body) && !body.includes('<!-- DAJC_WEEKLY_STATE:EDITORIAL_APPROVED -->');
}

/**
 * Open edition PRs that still need a decision for weeks up to `targetWeek`
 * (inclusive by default). Archived rejections are reported separately.
 */
export function unresolvedEditionPulls(pulls, targetWeek, { inclusive = true } = {}) {
  const editionPulls = (pulls || []).filter(pull => {
    const week = editionWeekOf(pull.headRefName);
    return week && (inclusive ? week <= targetWeek : week < targetWeek);
  });
  return {
    unresolved: editionPulls.filter(pull => !isArchivedRejection(pull)),
    archived: editionPulls.filter(isArchivedRejection),
  };
}

/**
 * Open publication PRs relevant to the target edition. `pending` is the
 * target week's PR, including regenerated `-retry-<run>` branches (W44's
 * retry PR was invisible to the old exact-branch lookup). `stale` are open
 * edition PRs for weeks that have already passed - W43's PR sat unmerged for
 * nine days without any alert.
 * @param {{ headRefName: string, url: string }[]} pulls - open PRs into main
 */
export function classifyEditionPulls(pulls, { branch, targetWeek }) {
  const isTarget = (head) => head === branch || head.startsWith(`${branch}-retry-`);
  const targetPulls = pulls.filter(pull => isTarget(String(pull.headRefName || '')));
  // A retained rejected audit must not hide a newer, approved replacement.
  const rejected = targetPulls.filter(pull => /REJECTED_BY_CLAUDE|DAJC_WEEKLY_STATE:(?:EDITORIAL_REJECTED|BLOCKED)/.test(String(pull.body || '')));
  const pending = targetPulls.find(pull => /DAJC_WEEKLY_STATE:EDITORIAL_APPROVED/.test(String(pull.body || ''))) ||
    targetPulls.find(pull => !rejected.includes(pull)) ||
    rejected.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0] || null;
  // Retained rejection archives are evidence, not stale publications.
  const { unresolved: stale, archived } = unresolvedEditionPulls(pulls, targetWeek, { inclusive: false });
  return { pending, stale, rejected, archived };
}
