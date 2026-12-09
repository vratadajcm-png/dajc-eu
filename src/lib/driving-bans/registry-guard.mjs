/**
 * Write protection for data/driving-bans/canonical.json.
 *
 * - Writer lock: an open PR that changes the registry relative to main holds the lock, unless it is a draft whose
 *   last commit is older than the lock TTL (abandoned draft). Expired drafts are reported, never silently ignored.
 * - Registry write invariant (CI): every change bumps dataset_version and appends at least one review_log entry,
 *   and the base review_log history is preserved unchanged. Two concurrent writers therefore always touch the same
 *   dataset_version line, so the later one conflicts textually and must be rebased onto the newer main
 *   (optimistic concurrency); a replayed review is rejected by its review_id.
 */
import { isDeepStrictEqual } from 'node:util';

export const REGISTRY_PATH = 'data/driving-bans/canonical.json';
export const DEFAULT_LOCK_TTL_HOURS = 72;

/**
 * @param prs [{number, draft, title, url, changes_registry, last_commit_at}]
 * @returns {{state:'FREE'|'HELD', holders:object[], expired:object[], ignored:number[]}}
 */
export function evaluateWriterLock(prs, { now = new Date(), ttlHours = DEFAULT_LOCK_TTL_HOURS, self = null } = {}) {
  if (!Number.isFinite(now?.getTime?.()) || !(ttlHours > 0)) throw new Error('Invalid writer-lock clock or TTL');
  const holders = [], expired = [], ignored = [];
  for (const pr of prs) {
    if (self !== null && Number(pr.number) === Number(self)) { ignored.push(pr.number); continue; }
    if (!pr.changes_registry) continue;
    const last = Date.parse(pr.last_commit_at ?? '');
    const ageHours = Number.isFinite(last) ? (now.getTime() - last) / 3600000 : Infinity;
    const entry = { number: pr.number, title: pr.title, url: pr.url, draft: Boolean(pr.draft), last_commit_at: pr.last_commit_at ?? null, age_hours: Number.isFinite(ageHours) ? Math.round(ageHours * 10) / 10 : null };
    // Only a draft can be abandoned: a ready-for-review registry PR waits for the owner and keeps the lock.
    if (pr.draft && ageHours > ttlHours) expired.push({ ...entry, reason: `DRAFT_INACTIVE_OVER_${ttlHours}H` });
    else holders.push(entry);
  }
  return { state: holders.length ? 'HELD' : 'FREE', ttl_hours: ttlHours, evaluated_at: now.toISOString(), holders, expired, ignored };
}

const ids = log => (Array.isArray(log) ? log : []).map(entry => entry?.review_id);

/** Validates a registry write of `head` on top of `base` (both raw JSON text). */
export function checkRegistryWrite(baseRaw, headRaw) {
  if (baseRaw === headRaw) return { changed: false, ok: true, errors: [], warnings: [] };
  const errors = [], warnings = [];
  let base, head;
  try { base = JSON.parse(baseRaw); head = JSON.parse(headRaw); } catch (error) { return { changed: true, ok: false, errors: [`INVALID_JSON: ${error.message}`], warnings }; }
  if (!head.dataset_version || head.dataset_version === base.dataset_version) errors.push(`DATASET_VERSION_NOT_BUMPED: ${head.dataset_version ?? '(missing)'}`);
  const baseLog = Array.isArray(base.review_log) ? base.review_log : [];
  const headLog = Array.isArray(head.review_log) ? head.review_log : [];
  const headById = new Map(headLog.map(entry => [entry?.review_id, entry]));
  const missing = baseLog.filter(entry => !headById.has(entry.review_id)).map(entry => entry.review_id);
  if (missing.length) errors.push(`REVIEW_HISTORY_LOST_OR_STALE_BASE: ${missing.join(', ')} (rebase onto the current main; never delete review history)`);
  const altered = baseLog.filter(entry => headById.has(entry.review_id) && !isDeepStrictEqual(entry, headById.get(entry.review_id))).map(entry => entry.review_id);
  if (altered.length) errors.push(`REVIEW_HISTORY_REWRITTEN: ${altered.join(', ')}`);
  const order = ids(headLog).filter(id => ids(baseLog).includes(id));
  if (!missing.length && !isDeepStrictEqual(order, ids(baseLog))) errors.push('REVIEW_HISTORY_REORDERED');
  const added = ids(headLog).filter(id => !ids(baseLog).includes(id));
  if (!added.length) errors.push('NO_REVIEW_LOG_ENTRY: every registry write records the review that produced it');
  if (new Set(ids(headLog)).size !== headLog.length || ids(headLog).some(id => typeof id !== 'string' || !id)) errors.push('REVIEW_ID_INVALID_OR_DUPLICATE');
  const headSources = new Set((head.sources || []).map(source => source.source_id));
  const droppedSources = (base.sources || []).map(source => source.source_id).filter(id => !headSources.has(id));
  if (droppedSources.length) warnings.push(`SOURCES_REMOVED: ${droppedSources.join(', ')} (evidence history; confirm in review)`);
  return { changed: true, ok: errors.length === 0, base_dataset_version: base.dataset_version ?? null, dataset_version: head.dataset_version ?? null, added_reviews: added, errors, warnings };
}
