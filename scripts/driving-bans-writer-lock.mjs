#!/usr/bin/env node
/**
 * Single-writer check for data/driving-bans/canonical.json, for the Thursday and daily routines before they edit
 * the registry. Read-only (GitHub REST via `gh api`). Exit 0 = FREE, 4 = HELD, 1 = check not possible (treat as HELD).
 * An open PR holds the lock when its own changes (main...head) touch the registry, unless it is a draft whose last
 * commit is older than --ttl-hours (default 72): such abandoned drafts are listed under `expired` for clean-up.
 */
import { execFileSync } from 'node:child_process';
import { evaluateWriterLock, REGISTRY_PATH, DEFAULT_LOCK_TTL_HOURS } from '../src/lib/driving-bans/registry-guard.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const repo = option('--repo', process.env.GITHUB_REPOSITORY || 'vratadajcm-png/dajc-eu');
const base = option('--base', 'main');
const self = option('--self', null);
const ttlHours = Number(option('--ttl-hours', String(DEFAULT_LOCK_TTL_HOURS)));
if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^[\w./-]+$/.test(base) || (self !== null && !/^\d+$/.test(self))) throw new Error('Invalid arguments');
const api = path => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }));
try {
  const prs = [];
  for (let page = 1; page <= 10; page++) {
    const batch = api(`repos/${repo}/pulls?state=open&per_page=100&page=${page}`);
    prs.push(...batch);
    if (batch.length < 100) break;
  }
  const rows = prs.map(pr => {
    const cmp = api(`repos/${repo}/compare/${encodeURIComponent(base)}...${pr.head.sha}`);
    const files = cmp.files || [];
    if (files.length >= 300) throw new Error(`PR #${pr.number}: compare lists 300+ files; cannot prove it leaves the registry untouched`);
    const changes = files.some(f => f.filename === REGISTRY_PATH || f.previous_filename === REGISTRY_PATH);
    // The compare list stops at 250 commits: read the head commit itself for the lock age.
    const head = changes ? api(`repos/${repo}/commits/${pr.head.sha}`) : null;
    return { number: pr.number, draft: pr.draft, title: pr.title, url: pr.html_url, changes_registry: changes, last_commit_at: head?.commit?.committer?.date ?? null };
  });
  const lock = evaluateWriterLock(rows, { now: new Date(), ttlHours, self });
  console.log(JSON.stringify({ repo, base, open_prs: rows.length, ...lock }, null, 2));
  if (lock.state === 'HELD') process.exitCode = 4;
} catch (error) {
  console.error(`WRITER_LOCK_CHECK_NOT_POSSIBLE: ${String(error.stderr || error.message).replace(/\b(?:gh[pousr]_|github_pat_)[A-Za-z0-9_]+/g, '[REDACTED]').slice(0, 400)}`);
  process.exitCode = 1;
}
