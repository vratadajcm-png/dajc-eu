#!/usr/bin/env node
// Two-hour operational watch for DAJC Driving Bans. Read-only for the registry.
// Usage: node scripts/driving-bans-two-hour-monitor.mjs [--output DIR]
//        [--previous PATH] [--state-dir DIR] [--only AT,DE] [--max-targets N]
//        [--host-interval-ms N]
// Exit: 0 ok; 3 degraded retrieval (fewer than half the jurisdictions have a
// reachable primary source). It never writes canonical.json and is not a legal review.
import { mkdirSync, readFileSync, writeFileSync, existsSync, appendFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { operationalWatchPlan } from '../config/driving-ban-sources/operational-watch.mjs';
import { officialAuthorityDomains } from '../config/official-authority-domains.mjs';
import { officialLegalHosts } from '../config/driving-ban-sources/official-legal-sources.mjs';
import { safeFetch } from '../src/lib/driving-bans/research/safe-fetch.mjs';
import { runTwoHourMonitor, twoHourMonitorMarkdown, watchAllowedHosts } from '../src/lib/driving-bans/two-hour-monitor.mjs';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); if (i < 0) return fallback; if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value: ${name}`); return args[i + 1]; };
const out = resolve(option('--output', 'artifacts/driving-bans'));
const only = option('--only', '') ? option('--only', '').split(',').map(code => code.trim().toUpperCase()).filter(code => /^[A-Z]{2}$/.test(code)) : null;
const maxTargetsArg = option('--max-targets', 'Infinity');
if (maxTargetsArg !== 'Infinity' && !/^[1-9]\d*$/.test(maxTargetsArg)) throw new Error('--max-targets must be a positive integer');
const maxTargets = Number(maxTargetsArg);
const hostIntervalMs = Number(option('--host-interval-ms', '400'));
if (!Number.isFinite(hostIntervalMs) || hostIntervalMs < 0) throw new Error('--host-interval-ms must be >= 0');
const previousPath = option('--previous', '');
const stateDir = option('--state-dir', '');
if (stateDir && (only || maxTargets !== Infinity)) throw new Error('--state-dir requires a full run');
const previous = previousPath && existsSync(resolve(previousPath)) ? JSON.parse(readFileSync(resolve(previousPath), 'utf8')) : null;
if (previous && (previous.schema_version !== 1 || !Array.isArray(previous.results))) throw new Error('Invalid previous two-hour monitor state');

const allowedHosts = watchAllowedHosts(operationalWatchPlan, [
  ...Object.values(officialAuthorityDomains).flat(),
  ...Object.values(officialLegalHosts).flat(),
  'ogd.ris.bka.gv.at',
]);

const report = await runTwoHourMonitor({
  plan: operationalWatchPlan,
  previous,
  only,
  maxTargets,
  hostIntervalMs,
  fetcher: url => safeFetch(url, { allowedHosts }),
});

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'two-hour-monitor.json'), JSON.stringify(report, null, 2) + '\n');
const markdown = twoHourMonitorMarkdown(report);
writeFileSync(join(out, 'two-hour-monitor.md'), markdown + '\n');
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '\n' + markdown + '\n');
console.log(markdown);

if (stateDir) {
  mkdirSync(stateDir, { recursive: true });
  const stamp = report.generated_at.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').slice(0, 15) + 'Z';
  const persistable = { schema_version: 1, generated_at: report.generated_at, results: report.results.map(row => ({
    source_id: row.source_id, jurisdiction: row.jurisdiction, url: row.url, availability: row.availability,
    content_sha256: row.content_sha256, retrieved_at: row.retrieved_at, last_good_at: row.last_good_at, state: row.availability,
  })), findings: report.findings.map(row => ({ dedupe_key: row.dedupe_key, jurisdiction: row.jurisdiction, source_id: row.source_id })) };
  writeFileSync(join(stateDir, 'latest.json'), JSON.stringify(persistable, null, 2) + '\n');
  mkdirSync(join(stateDir, 'history'), { recursive: true });
  writeFileSync(join(stateDir, 'history', `${stamp}.json`), JSON.stringify(persistable, null, 2) + '\n');
}

const reachableJurisdictions = report.summary.jurisdictions_with_reachable_primary;
if (!only && maxTargets === Infinity && reachableJurisdictions < 25) process.exitCode = 3;
