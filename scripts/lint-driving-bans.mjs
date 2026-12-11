import { dajcCoverageCount, dajcCoverageCodes } from '../config/europe-coverage.mjs';
/** Scoped syntax, provenance and consumer-boundary lint; not an external legal review. */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {canonicalDrivingBans, getDrivingBansSnapshot} from '../config/driving-ban-calendars/runtime.mjs';
const files = ['src/lib/driving-bans/core.mjs','config/driving-ban-calendars/canonical.mjs','config/driving-ban-calendars/index.mjs','config/driving-ban-calendars/runtime.mjs','tests/driving-bans-cases.mjs','tests/driving-bans-production-cases.mjs','tests/run-driving-bans.mjs','scripts/lint-driving-bans.mjs','scripts/audit-driving-bans.mjs','src/lib/driving-bans/source-registry.mjs','config/driving-ban-sources/index.mjs','config/driving-ban-sources/provider-candidates.mjs','scripts/export-driving-ban-sources.mjs','src/lib/driving-bans/review-workflow.mjs','src/lib/driving-bans/evidence-store.mjs','scripts/driving-bans-evidence.mjs','scripts/driving-bans-evidence-demo.mjs','src/lib/driving-bans/rule-checks.mjs','src/lib/driving-bans/legal-changes.mjs','scripts/driving-bans-changes.mjs','src/lib/driving-bans/audit-report.mjs','scripts/driving-bans-technical-status.mjs','src/lib/driving-bans/thursday-gate.mjs','src/lib/driving-bans/registry-guard.mjs','scripts/driving-bans-registry-guard.mjs','scripts/driving-bans-writer-lock.mjs','src/lib/driving-bans/web-leads.mjs','scripts/driving-bans-web-leads.mjs'];
for (const file of files) execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
for (const source of canonicalDrivingBans.sources) assert(!new URL(source.url).hostname.endsWith('.invalid'),'Synthetic source cannot be production evidence');
for (const file of ['src/pages/driving-bans.astro','src/pages/api/driving-bans.ics.ts','src/pages/api/driving-bans.json.ts','src/lib/intelligence/driving-bans-adapter.ts']) {
  const code=readFileSync(file,'utf8');
  assert(code.includes('driving-ban-calendars/runtime.mjs'),`${file}: missing canonical boundary`);
  assert(!/from\s+['"][^'"]*(?:driving-bans-legacy|verified-sep-oct-2026|current-exceptions|public-holidays|tests\/fixtures|driving-bans\/staging|evidence-store|review-workflow)/.test(code),`${file}: archived, test or unapproved staging evidence imported at runtime`);
}
// Intelligence and AI contracts stay unreleased. Research and AI modules never reach a page or
// API route. The other Intelligence modules only reach the gated customer and admin areas
// (sign-in, subscriptions, personal calendars), and only in a file that checks the gate.
const UNRELEASED_INTELLIGENCE=/from\s+['"][^'"]*(?:driving-bans-relevance|driving-bans-calendar|driving-bans-query|driving-bans-alerts|intelligence\/entitlements|intelligence\/accounts|intelligence\/account-forms)/;
const NEVER_IN_ROUTES=/from\s+['"][^'"]*(?:driving-bans-ai-contract|driving-bans-ai-explain|driving-bans-intelligence-api|driving-ban-connectors|driving-bans\/research\/|lib\/ai\/)/;
const GATED_ROUTES=/^src\/pages\/(?:intelligence\/account\/|api\/intelligence\/|partner-portal\/admin\/intelligence\/|partner-portal\/admin\/index\.astro$)/;
for (const file of execFileSync('git',['ls-files','src/pages'],{encoding:'utf8'}).split('\n').filter(name=>/\.(astro|ts|mjs|js)$/.test(name))) {
  const code=readFileSync(file,'utf8');
  assert(!NEVER_IN_ROUTES.test(code),`${file}: unreleased Driving Bans Intelligence, research or AI module imported by a route`);
  if (UNRELEASED_INTELLIGENCE.test(code)) assert(GATED_ROUTES.test(file)&&/(?:notFoundUnlessIntelligenceAccounts|isIntelligenceAccountsEnabled)\(\)/.test(code),`${file}: unreleased Driving Bans Intelligence module imported outside a gated customer or admin route`);
}
// Research prepares drafts only: syntax of every research module, and none writes the canonical dataset.
for (const file of ['src/lib/ai/providers.mjs','src/lib/ai/orchestrator.mjs','src/lib/ai/model-profile.mjs','scripts/ai-benchmark-consolidate.mjs','scripts/driving-bans-research-live.mjs','scripts/ai-lab-live-evidence.mjs','src/lib/driving-bans/research/safe-fetch.mjs','src/lib/driving-bans/research/documents.mjs','src/lib/driving-bans/research/discovery.mjs','src/lib/driving-bans/research/extraction.mjs','src/lib/driving-bans/research/cross-check.mjs','src/lib/driving-bans/research/proposal.mjs','src/lib/driving-bans/research/pipeline.mjs','src/lib/driving-bans/research/promote.mjs','src/lib/driving-bans/research/config.mjs','scripts/driving-bans-research.mjs']) execFileSync(process.execPath,['--check',file],{stdio:'inherit'});
for (const file of execFileSync('git',['ls-files','src/lib/driving-bans/research','src/lib/ai','scripts/driving-bans-research.mjs','scripts/driving-bans-research-live.mjs'],{encoding:'utf8'}).split('\n').filter(name=>/\.mjs$/.test(name))) {
  assert(!/(?:writeFileSync|appendFileSync|renameSync|copyFileSync)\([^)]*canonical/i.test(readFileSync(file,'utf8')),`${file}: research must never write canonical.json`);
}
// Ask DAJC AI reads driving-ban facts only through the adapter and the shared AI contract: no direct
// canonical data, no staging or review-layer writes, never the paid authorisation path, the paid
// Intelligence API or the research AI (no user question reaches a research model). The one research
// file it may use is safe-fetch.mjs, a network helper without models, tools or writes.
for (const file of execFileSync('git',['ls-files','src/lib/ask'],{encoding:'utf8'}).split('\n').filter(name=>/\.(ts|mjs)$/.test(name)&&!name.includes('__tests__'))) {
  assert(!/from\s+['"][^'"]*(?:driving-ban-calendars|data\/driving-bans|canonical\.json|driving-bans\/staging|evidence-store|review-workflow|web-leads|intelligence\/entitlements|driving-bans-intelligence-api|driving-bans\/research\/(?!safe-fetch\.mjs['"])|lib\/ai\/|\.\.\/ai\/)|answerDrivingBansQuery/.test(readFileSync(file,'utf8')),`${file}: Ask reads driving bans only through driving-bans-adapter and driving-bans-ai-contract`);
}
const askOwnData=readFileSync('src/lib/ask/own-data.ts','utf8');
assert(askOwnData.includes('intelligence/driving-bans-adapter')&&askOwnData.includes('answerFreeAskQuery'),'src/lib/ask/own-data.ts: driving-ban facts must come through driving-bans-adapter and answerFreeAskQuery');
assert.equal(getDrivingBansSnapshot().jurisdictions.length,dajcCoverageCount);
console.log('Driving Bans scoped lint: syntax, production provenance, canonical consumer boundaries PASS');
