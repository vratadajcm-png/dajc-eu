#!/usr/bin/env node
/** CI guard for registry writes (optimistic concurrency and append-only review history). Read-only. */
import { execFileSync } from 'node:child_process';
import { readFileSync, appendFileSync } from 'node:fs';
import { checkRegistryWrite, REGISTRY_PATH } from '../src/lib/driving-bans/registry-guard.mjs';

const args = process.argv.slice(2);
const i = args.indexOf('--base-ref');
const baseRef = i >= 0 ? args[i + 1] : 'origin/main';
if (!/^[\w./-]+$/.test(baseRef || '')) throw new Error('Invalid --base-ref');
let baseRaw;
try { baseRaw = execFileSync('git', ['show', `${baseRef}:${REGISTRY_PATH}`], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }); }
catch (error) { console.error(`::error::Cannot read ${REGISTRY_PATH} at ${baseRef}: ${String(error.stderr || error.message).trim().slice(0, 300)}`); process.exit(1); }
const result = checkRegistryWrite(baseRaw, readFileSync(REGISTRY_PATH, 'utf8'));
console.log(JSON.stringify({ base_ref: baseRef, ...result }, null, 2));
for (const warning of result.warnings) console.log(`::warning title=Driving Bans registry::${warning}`);
const md = !result.changed ? 'Driving Bans registry: unchanged in this PR.' : `Driving Bans registry write ${result.base_dataset_version} → ${result.dataset_version}: **${result.ok ? 'PASS' : 'FAIL'}**${result.errors.length ? '\n\n' + result.errors.map(e => `- ${e}`).join('\n') : ''}`;
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md + '\n');
if (!result.ok) { for (const e of result.errors) console.error(`::error title=Driving Bans registry write rejected::${e}`); process.exitCode = 1; }
