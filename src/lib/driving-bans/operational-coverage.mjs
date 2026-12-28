/**
 * Operational coverage of DAJC Driving Bans: 50 jurisdictions from
 * config/europe-coverage.mjs and the restriction categories required for
 * freight monitoring. This layer never writes canonical.json, never refreshes
 * legal verification dates and never treats a missing or unavailable source as
 * confirmation that no restriction exists.
 */
import {
  dajcEuropeCoverage, dajcCoverageCount, corridorOnlyJurisdictions, geographicScopePolicy, COVERAGE_VERSION,
} from '../../../config/europe-coverage.mjs';
import { SCOPE_CHECKS, publicationWindow, operationalHorizon } from './core.mjs';

export const OPERATIONAL_VERIFICATION_STATES = Object.freeze([
  'PRIMARY_VERIFIED', 'SECONDARY_VERIFIED', 'UNVERIFIED', 'SOURCE_UNAVAILABLE', 'NO_BAN_CONFIRMED', 'CONFLICT',
]);

/** User-facing freight restriction categories. Distinct from the 12 legal SCOPE_CHECKS. */
export const OPERATIONAL_CATEGORIES = Object.freeze([
  'WEEKEND_HOLIDAY_SEASONAL',
  'REGIONAL_TEMPORARY',
  'WORKS_BRIDGES_TUNNELS_RAMPS',
  'ABNORMAL_OVERWEIGHT',
  'DIMENSION_WEIGHT_AXLE',
  'ADR_TUNNEL',
  'LEZ_ZEZ_EMISSIONS',
  'BORDER_CROSSINGS',
  'METEOROLOGICAL',
  'POLICE_TECHNICAL_ESCORT',
  'EXCEPTIONAL_EVENTS_INFRA_DAMAGE',
]);

export const HUB_BATCH_LIMIT = 35;

const LEGAL_SCOPE_TO_CATEGORY = Object.freeze({
  weekend: 'WEEKEND_HOLIDAY_SEASONAL', holidays: 'WEEKEND_HOLIDAY_SEASONAL', holiday_eves: 'WEEKEND_HOLIDAY_SEASONAL',
  seasonal: 'WEEKEND_HOLIDAY_SEASONAL', summer_winter: 'WEEKEND_HOLIDAY_SEASONAL', night: 'WEEKEND_HOLIDAY_SEASONAL',
  special_calendar: 'WEEKEND_HOLIDAY_SEASONAL',
  regional: 'REGIONAL_TEMPORARY', corridors: 'REGIONAL_TEMPORARY', directional: 'REGIONAL_TEMPORARY',
  weight_specific: 'DIMENSION_WEIGHT_AXLE',
  exceptional: 'ABNORMAL_OVERWEIGHT',
});

const SOURCE_CATEGORY_MAP = Object.freeze({
  STATUTORY_WEEKEND_HOLIDAY: ['WEEKEND_HOLIDAY_SEASONAL'],
  NIGHT_SEASONAL: ['WEEKEND_HOLIDAY_SEASONAL'],
  REGIONAL_DIRECTIONAL: ['REGIONAL_TEMPORARY'],
  TEMPORARY_RESTRICTIONS_CLOSURES: ['REGIONAL_TEMPORARY', 'WORKS_BRIDGES_TUNNELS_RAMPS', 'EXCEPTIONAL_EVENTS_INFRA_DAMAGE'],
  WEIGHT_DIMENSION: ['DIMENSION_WEIGHT_AXLE', 'ABNORMAL_OVERWEIGHT'],
  ADR_SPECIAL_TRANSPORT: ['ADR_TUNNEL', 'ABNORMAL_OVERWEIGHT'],
  EXCEPTIONS_PERMITS_DECISIONS: ['POLICE_TECHNICAL_ESCORT', 'ABNORMAL_OVERWEIGHT'],
  AUXILIARY_TRAFFIC_INFRASTRUCTURE: ['WORKS_BRIDGES_TUNNELS_RAMPS', 'BORDER_CROSSINGS'],
});

export function operationalCheckWindow(now = new Date()) {
  const publication = publicationWindow(now);
  const horizon = operationalHorizon(publication);
  const [year, month] = horizon.from.split('-').map(Number);
  const currentMonth = { from: horizon.from, to: new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10), month: horizon.from.slice(0, 7) };
  const nextStart = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const nextMonth = { from: nextStart, to: horizon.to, month: nextStart.slice(0, 7) };
  return { timezone: 'Europe/Prague', current_month: currentMonth, next_month: nextMonth, horizon, publication };
}

export function hostOf(url) {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; }
}

/** Two publications of the same notice are not independent evidence. */
export function sourcesAreIndependent(a, b) {
  if (!a || !b) return false;
  if (a.url && b.url && a.url === b.url) return false;
  const hostA = hostOf(a.url), hostB = hostOf(b.url);
  if (hostA && hostB && hostA === hostB) return false;
  if (a.syndicated_from && (a.syndicated_from === b.url || a.syndicated_from === b.syndicated_from)) return false;
  if (b.syndicated_from && (b.syndicated_from === a.url || b.syndicated_from === a.syndicated_from)) return false;
  const titleA = normalizeTitle(a.title || a.name), titleB = normalizeTitle(b.title || b.name);
  if (titleA && titleA === titleB && a.published_at && a.published_at === b.published_at) return false;
  return Boolean(hostA && hostB && hostA !== hostB);
}

const normalizeTitle = value => String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Secondary findings need either the primary instrument or a second independent
 * trusted secondary source. A single secondary report stays UNVERIFIED.
 * An unavailable source is never treated as NO_BAN_CONFIRMED.
 */
export function classifyFindingVerification({ primary = null, secondaries = [], unavailable = false, conflict = false, explicitNoBan = false } = {}) {
  if (conflict) return 'CONFLICT';
  if (unavailable && !primary?.ok) return 'SOURCE_UNAVAILABLE';
  if (primary?.ok && primary.role === 'PRIMARY') return explicitNoBan ? 'NO_BAN_CONFIRMED' : 'PRIMARY_VERIFIED';
  const independent = [];
  for (const source of secondaries.filter(item => item?.ok)) {
    if (independent.every(other => sourcesAreIndependent(other, source))) independent.push(source);
  }
  if (independent.length >= 2) return explicitNoBan ? 'UNVERIFIED' : 'SECONDARY_VERIFIED';
  return 'UNVERIFIED';
}

export function assertCoverageIdentities(identities = dajcEuropeCoverage) {
  if (identities.length !== 50 || identities.length !== dajcCoverageCount) throw new Error('Operational coverage must use the 50 approved jurisdictions');
  const codes = identities.map(([code]) => code);
  if (new Set(codes).size !== 50) throw new Error('Duplicate operational jurisdiction');
  for (const code of corridorOnlyJurisdictions) {
    if (!codes.includes(code)) throw new Error(`Missing corridor jurisdiction ${code}`);
  }
  return identities;
}

function sourceJurisdiction(source, canonical) {
  if (source.jurisdiction) return source.jurisdiction;
  for (const rule of canonical.rules || []) {
    if (rule.source_id === source.source_id || (rule.evidence_ids || []).includes(source.source_id)) return rule.jurisdiction;
  }
  for (const row of canonical.jurisdictions || []) {
    if ((row.source_ids || []).includes(source.source_id)) return row.jurisdiction;
  }
  return null;
}

function addTarget(bucket, target) {
  if (!target?.url || !/^https:\/\//.test(target.url)) return;
  const key = `${target.jurisdiction}|${target.url}`;
  if (bucket.seen.has(key)) return;
  bucket.seen.add(key);
  bucket.targets.push(target);
}

/**
 * Watch list assembled only from registries already in this repository.
 * It is not a second geographic register.
 */
/**
 * @param {{ canonical?: any, identities?: any, oversizeSources?: any[], legalPublishers?: Record<string, any[]>, authorityDomains?: Record<string, string[]>, providerCandidates?: any[], officialSeeds?: any[] }} [options]
 */
export function buildOperationalWatchPlan({
  canonical, identities = dajcEuropeCoverage, oversizeSources = [], legalPublishers = {},
  authorityDomains = {}, providerCandidates = [], officialSeeds = [],
} = {}) {
  assertCoverageIdentities(identities);
  const bucket = { seen: new Set(), targets: [] };
  for (const source of canonical.sources || []) {
    const jurisdiction = sourceJurisdiction(source, canonical);
    if (!jurisdiction) continue;
    const ogd = String(source.retrieval_method || '').match(/https:\/\/ogd\.ris\.bka\.gv\.at\/Dokumente\/[A-Za-z]+\/[A-Z]{3}\d+\/[A-Z]{3}\d+\.(?:html|xml|pdf)/)?.[0];
    const url = ogd || source.url;
    addTarget(bucket, {
      source_id: source.source_id, jurisdiction, url, role: source.role === 'PRIMARY' ? 'PRIMARY' : 'SECONDARY',
      protocol: protocolOf(url, source.retrieval_method), categories: categoriesForCanonicalSource(source, canonical, jurisdiction),
      origin: 'CANONICAL', fallback: false,
    });
  }
  for (const seed of officialSeeds) {
    addTarget(bucket, {
      source_id: seed.source_id, jurisdiction: seed.jurisdiction, url: seed.url, role: 'PRIMARY',
      protocol: 'HTML_PDF', categories: [...OPERATIONAL_CATEGORIES], origin: 'OFFICIAL_SEED', fallback: false,
    });
  }
  for (const [code, publishers] of Object.entries(legalPublishers)) {
    for (const publisher of publishers) {
      addTarget(bucket, {
        source_id: `gazette:${code}:${publisher.host}`, jurisdiction: code, url: `https://${publisher.host}/`,
        role: 'PRIMARY', protocol: 'HTML_PDF', categories: ['WEEKEND_HOLIDAY_SEASONAL', 'REGIONAL_TEMPORARY', 'DIMENSION_WEIGHT_AXLE', 'ADR_TUNNEL'],
        origin: 'OFFICIAL_GAZETTE', fallback: true,
      });
    }
  }
  for (const source of oversizeSources) {
    const urls = [source.feedUrl, source.url, ...(source.htmlUrls || [])].filter(Boolean);
    urls.forEach((url, index) => addTarget(bucket, {
      source_id: `oversize:${source.id}:${index}`, jurisdiction: source.country, url, role: 'PRIMARY',
      protocol: source.feedUrl && url === source.feedUrl ? 'RSS_ATOM' : 'HTML_PDF',
      categories: ['REGIONAL_TEMPORARY', 'WORKS_BRIDGES_TUNNELS_RAMPS', 'ABNORMAL_OVERWEIGHT', 'EXCEPTIONAL_EVENTS_INFRA_DAMAGE', 'POLICE_TECHNICAL_ESCORT'],
      origin: 'OVERSIZE_MONITORING', fallback: index > 0, region: source.region || null,
    }));
  }
  for (const candidate of providerCandidates) {
    if (!candidate.url) continue;
    addTarget(bucket, {
      source_id: candidate.source_id, jurisdiction: candidate.jurisdiction, url: candidate.url, role: candidate.role || 'PRIMARY',
      protocol: candidate.acquisition?.method || protocolOf(candidate.url), categories: mapSourceCategories(candidate.categories),
      origin: 'PROVIDER_CANDIDATE', fallback: true,
    });
  }
  for (const [code] of identities) {
    const own = bucket.targets.filter(target => target.jurisdiction === code);
    if (own.length) continue;
    const domain = (authorityDomains[code] || [])[0];
    if (domain) {
      addTarget(bucket, {
        source_id: `authority:${code}:${domain}`, jurisdiction: code, url: `https://${domain}/`, role: 'PRIMARY',
        protocol: 'HTML_PDF', categories: [...OPERATIONAL_CATEGORIES], origin: 'AUTHORITY_DOMAIN', fallback: true,
      });
    }
  }
  const missing = identities.map(([code]) => code).filter(code => !bucket.targets.some(target => target.jurisdiction === code));
  return {
    coverage_version: COVERAGE_VERSION,
    coverage_authority: 'config/europe-coverage.mjs',
    jurisdictions: identities.map(([code, name]) => ({
      jurisdiction: code, name,
      corridor_only: corridorOnlyJurisdictions.includes(code),
      geographic_scope: corridorOnlyJurisdictions.includes(code) ? geographicScopePolicy.corridor_scope : geographicScopePolicy.regional_scope,
      targets: bucket.targets.filter(target => target.jurisdiction === code),
    })),
    targets: bucket.targets,
    missing_watch_targets: missing,
  };
}

function protocolOf(url, method = '') {
  const value = `${url} ${method}`.toLowerCase();
  if (/datex/.test(value)) return 'DATEX_II';
  if (/rss|atom|feed/.test(value)) return 'RSS_ATOM';
  if (/\.json(\?|$)/.test(value) || /json/.test(method)) return 'JSON_API';
  if (/\.xml(\?|$)/.test(value)) return 'XML_API';
  return 'HTML_PDF';
}

function mapSourceCategories(categories = []) {
  const out = new Set();
  for (const category of categories) for (const mapped of SOURCE_CATEGORY_MAP[category] || []) out.add(mapped);
  return out.size ? [...out] : [...OPERATIONAL_CATEGORIES];
}

function categoriesForCanonicalSource(source, canonical, jurisdiction) {
  const categories = new Set();
  const row = (canonical.jurisdictions || []).find(item => item.jurisdiction === jurisdiction);
  for (const [key, check] of Object.entries(row?.scope_checks || {})) {
    if ((check.evidence_ids || []).includes(source.source_id) && LEGAL_SCOPE_TO_CATEGORY[key]) categories.add(LEGAL_SCOPE_TO_CATEGORY[key]);
  }
  for (const rule of canonical.rules || []) {
    if (rule.jurisdiction !== jurisdiction) continue;
    if (rule.source_id !== source.source_id && !(rule.evidence_ids || []).includes(source.source_id)) continue;
    categories.add('WEEKEND_HOLIDAY_SEASONAL');
    if ((rule.regions || []).length || (rule.direction && !/^Both directions/i.test(rule.direction))) categories.add('REGIONAL_TEMPORARY');
    if (rule.weight_threshold) categories.add('DIMENSION_WEIGHT_AXLE');
    if (rule.adr_relevance && rule.adr_relevance !== 'none') categories.add('ADR_TUNNEL');
    if (rule.exceptional_relevance && rule.exceptional_relevance !== 'none') categories.add('ABNORMAL_OVERWEIGHT');
  }
  return categories.size ? [...categories] : ['WEEKEND_HOLIDAY_SEASONAL'];
}

function legalCategoryState(row, category, horizon) {
  const checks = SCOPE_CHECKS.filter(key => LEGAL_SCOPE_TO_CATEGORY[key] === category);
  if (!checks.length) return null;
  if (row.verification_state === 'SOURCE_UNAVAILABLE') return 'SOURCE_UNAVAILABLE';
  const reviewedTo = row.reviewed_span?.to || row.reviewed_through || null;
  const reviewed = Boolean(reviewedTo && reviewedTo >= horizon.to);
  const complete = row.coverage_complete && row.verification_state === 'PRIMARY_VERIFIED' && reviewed
    && checks.every(key => row.scope_checks?.[key]?.state === 'PRIMARY_VERIFIED' && row.scope_checks[key].evidence_ids?.length);
  if (complete) return row.ban_state === 'NO_BAN' ? 'NO_BAN_CONFIRMED' : 'PRIMARY_VERIFIED';
  if (checks.some(key => row.scope_checks?.[key]?.state === 'PRIMARY_VERIFIED')) return 'UNVERIFIED';
  return 'UNVERIFIED';
}

function monitorCategoryState(monitorRow, category) {
  if (!monitorRow) return null;
  const cell = monitorRow.categories?.[category];
  if (cell && OPERATIONAL_VERIFICATION_STATES.includes(cell.state)) return cell.state;
  if (monitorRow.availability === 'SOURCE_UNAVAILABLE' && !(monitorRow.reachable_primary > 0)) return 'SOURCE_UNAVAILABLE';
  return null;
}

function worse(a, b) {
  const rank = { CONFLICT: 0, SOURCE_UNAVAILABLE: 1, UNVERIFIED: 2, SECONDARY_VERIFIED: 3, PRIMARY_VERIFIED: 4, NO_BAN_CONFIRMED: 4 };
  if (!a) return b;
  if (!b) return a;
  return rank[a] <= rank[b] ? a : b;
}

/**
 * Build the 50 × category matrix. COMPLETE is allowed only when every
 * jurisdiction and every category is PRIMARY_VERIFIED or NO_BAN_CONFIRMED
 * for both the current and the next calendar month.
 */
/**
 * @param {{ canonical?: any, view?: any, identities?: any, watchPlan?: any, monitorReport?: any, now?: Date }} [options]
 */
export function buildOperationalCoverage({
  canonical, view, identities = dajcEuropeCoverage, watchPlan, monitorReport = null, now = new Date(),
} = {}) {
  assertCoverageIdentities(identities);
  const window = operationalCheckWindow(now);
  const plan = watchPlan || buildOperationalWatchPlan({ canonical, identities });
  const monitorByJurisdiction = new Map((monitorReport?.jurisdictions || []).map(row => [row.jurisdiction, row]));
  const jurisdictions = identities.map(([code, name]) => {
    const row = (view?.jurisdictions || canonical.jurisdictions).find(item => item.jurisdiction === code);
    const monitorRow = monitorByJurisdiction.get(code);
    const categories = {};
    const reasons = [...(row?.coverage_failures || [])];
    for (const category of OPERATIONAL_CATEGORIES) {
      const legal = legalCategoryState(row || {}, category, window.horizon);
      const monitored = monitorCategoryState(monitorRow, category);
      // A successful fetch is availability evidence, not legal verification.
      const state = legal && legal !== 'UNVERIFIED' ? legal : (monitored === 'SOURCE_UNAVAILABLE' && !legal ? 'SOURCE_UNAVAILABLE' : (legal || monitored || 'UNVERIFIED'));
      const safeState = state === 'NO_BAN_CONFIRMED' && row?.ban_state !== 'NO_BAN' ? 'UNVERIFIED' : state;
      categories[category] = {
        state: safeState,
        legal_scope_complete: legal === 'PRIMARY_VERIFIED' || legal === 'NO_BAN_CONFIRMED',
        monitor_state: monitored,
      };
      if (safeState !== 'PRIMARY_VERIFIED' && safeState !== 'NO_BAN_CONFIRMED') {
        reasons.push(`${category}:${safeState}`);
      }
    }
    if (corridorOnlyJurisdictions.includes(code)) reasons.push('CORRIDOR_SCOPE_MOTORWAY_MAIN_ROAD_ONLY');
    if (row?.awaiting_publication?.length) reasons.push('AWAITING_OFFICIAL_PUBLICATION');
    const categoryStates = Object.values(categories).map(cell => cell.state);
    const complete = categoryStates.every(state => state === 'PRIMARY_VERIFIED' || state === 'NO_BAN_CONFIRMED');
    return {
      jurisdiction: code, name,
      corridor_only: corridorOnlyJurisdictions.includes(code),
      legal_verification_state: row?.verification_state || 'UNVERIFIED',
      legal_ban_state: row?.ban_state || 'UNKNOWN',
      legal_coverage_complete: Boolean(row?.coverage_complete),
      categories,
      complete,
      partial_reasons: [...new Set(reasons)],
      watch_targets: plan.jurisdictions.find(item => item.jurisdiction === code)?.targets.length || 0,
      unavailable_sources: monitorRow?.unavailable_sources || [],
      secondary_verified: monitorRow?.secondary_verified || [],
    };
  });
  const category_coverage = Object.fromEntries(OPERATIONAL_CATEGORIES.map(category => {
    const counts = Object.fromEntries(OPERATIONAL_VERIFICATION_STATES.map(state => [state, 0]));
    for (const row of jurisdictions) counts[row.categories[category].state]++;
    return [category, counts];
  }));
  const complete = jurisdictions.every(row => row.complete);
  return {
    schema: 'dajc.driving-bans.operational-coverage/1',
    generated_at: now.toISOString(),
    coverage_version: COVERAGE_VERSION,
    coverage_authority: 'config/europe-coverage.mjs',
    tracked: jurisdictions.length,
    window,
    geographic_scope: geographicScopePolicy,
    jurisdictions,
    category_coverage,
    complete,
    state: complete ? 'COMPLETE' : jurisdictions.some(row => Object.values(row.categories).some(cell => cell.state === 'PRIMARY_VERIFIED' || cell.state === 'SECONDARY_VERIFIED')) ? 'PARTIAL' : 'UNVERIFIED',
    legal_review_performed: false,
    note: 'Operational monitoring does not verify law. UNAVAILABLE and UNVERIFIED never mean no restriction. COMPLETE requires primary evidence for every jurisdiction and category.',
  };
}

export function partialReasons(coverage) {
  return coverage.jurisdictions
    .filter(row => !row.complete)
    .map(row => ({ jurisdiction: row.jurisdiction, reasons: row.partial_reasons, legal_ban_state: row.legal_ban_state, legal_verification_state: row.legal_verification_state }));
}

export function batchRecords(records, limit = HUB_BATCH_LIMIT) {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('Invalid batch limit');
  const unique = [];
  const seen = new Set();
  for (const record of records) {
    const key = record.dedupe_key || record.id || JSON.stringify(record);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(record);
  }
  const batches = [];
  for (let i = 0; i < unique.length; i += limit) batches.push(unique.slice(i, i + limit));
  return { limit, total: unique.length, batches, dropped_duplicates: records.length - unique.length };
}

export function hubOperationalReport(coverage, monitorReport = null) {
  const unavailable = [];
  const secondary = [];
  for (const row of coverage.jurisdictions) {
    for (const source of row.unavailable_sources) unavailable.push({ ...source, jurisdiction: row.jurisdiction, dedupe_key: `${row.jurisdiction}|${source.source_id || source.url}` });
    for (const finding of row.secondary_verified) secondary.push({ ...finding, jurisdiction: row.jurisdiction, dedupe_key: finding.dedupe_key || `${row.jurisdiction}|${finding.id}` });
  }
  for (const source of monitorReport?.unavailable_sources || []) {
    unavailable.push({ ...source, dedupe_key: `${source.jurisdiction}|${source.source_id || source.url}` });
  }
  return {
    geographic_coverage: {
      tracked: coverage.tracked,
      authority: coverage.coverage_authority,
      corridor_only: [...corridorOnlyJurisdictions],
      complete_jurisdictions: coverage.jurisdictions.filter(row => row.complete).map(row => row.jurisdiction),
    },
    category_coverage: coverage.category_coverage,
    primary_source_availability: monitorReport?.primary_source_availability || {
      checked: 0, reachable: 0, unavailable: 0, note: 'No two-hour monitor report was supplied for this snapshot.',
    },
    secondary_verified_findings: batchRecords(secondary),
    unavailable_sources: batchRecords(unavailable),
    partial_reasons: batchRecords(partialReasons(coverage).map(row => ({ ...row, dedupe_key: row.jurisdiction }))),
    operational_state: coverage.state,
    complete: coverage.complete === true,
  };
}
