#!/usr/bin/env node
// Protected, exact-head merge of an independently approved Weekly edition.
// Waits for GitHub to CREATE the required checks (they appear seconds to
// minutes after the PR is opened) and then for them to COMPLETE. It never
// merges without both required checks and never uses --admin.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { protectedMergeState } from './lib/publication-approval.mjs';

const NOT_REPORTED = /no (?:required )?checks reported/i;

/**
 * Required checks of the PR. `gh pr checks` exits 8 while checks are pending
 * (JSON still on stdout) and exits 1 with "no required checks reported" before
 * GitHub has created them; the latter is a pending state, not an error.
 */
export function readRequiredChecks(run, prUrl) {
  try {
    return { checks: JSON.parse(run(['pr', 'checks', prUrl, '--required', '--json', 'bucket,name'])), reported: true };
  } catch (error) {
    const stdout = String(error?.stdout ?? '').trim();
    const stderr = String(error?.stderr ?? '');
    if (stdout) {
      try { return { checks: JSON.parse(stdout), reported: true }; } catch { /* fall through */ }
    }
    if (NOT_REPORTED.test(stderr) || NOT_REPORTED.test(stdout)) return { checks: [], reported: false };
    throw new Error('Cannot read main required checks');
  }
}

/**
 * Bounded wait-and-merge loop. During `creationGraceMs` an absent or partial
 * required-check list is "pending" (GitHub has not created them yet); after
 * that the strict protectedMergeState decides, so a branch without required
 * protection is still refused.
 */
export async function runProtectedMerge({ prUrl, expectedHead, run, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
  clock = () => Date.now(), attempts = 50, intervalMs = 30_000, creationGraceMs = 15 * 60_000, log = console.log }) {
  if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(prUrl || '') || !/^[a-f0-9]{40}$/.test(expectedHead || '')) throw new Error('Missing pinned publication PR/head');
  const started = clock();
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const pr = JSON.parse(run(['pr', 'view', prUrl, '--json', 'headRefOid,baseRefName,state,isDraft,body,statusCheckRollup,mergeStateStatus']));
    const { checks, reported } = readRequiredChecks(run, prUrl);
    const withinGrace = clock() - started < creationGraceMs;
    const result = protectedMergeState(pr, checks, expectedHead, { awaitCheckCreation: withinGrace });
    if (!reported && result.status !== 'blocked') log(`Required checks not created yet (${attempt}/${attempts}); waiting for GitHub.`);
    if (result.status === 'blocked') throw new Error(result.reason);
    if (result.status === 'ready') {
      // GitHub rechecks rules and the expected head atomically; never --admin.
      run(['pr', 'merge', prUrl, '--squash', '--match-head-commit', expectedHead]);
      log(`Merged independently approved edition through main protection: ${prUrl} (${expectedHead})`);
      return { merged: true, attempts: attempt };
    }
    log(`Merge pending ${attempt}/${attempts}: ${result.reason}`);
    if (attempt < attempts) await sleep(intervalMs);
  }
  throw new Error('Protected merge timed out; publication remains blocked');
}

async function main() {
  const { PR_URL, EXPECTED_PR_HEAD } = process.env;
  if (process.env.UNATTENDED !== 'true') throw new Error('Autonomous merge BLOCKED: DAJC_WEEKLY_PR_TOKEN did not open the PR with unattended CI permission');
  const run = args => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  await runProtectedMerge({ prUrl: PR_URL, expectedHead: EXPECTED_PR_HEAD, run });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
