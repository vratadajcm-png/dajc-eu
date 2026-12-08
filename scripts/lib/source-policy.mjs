// One canonical provenance and expansion policy for DAJC European freight news.
// Search is OPEN-WEB (not a fixed site allowlist); this register only identifies
// known primary authorities for priority and attribution.
import { oversizeSources } from '../../config/oversize-sources/index.mjs';
import { officialAuthorityDomains } from '../../config/official-authority-domains.mjs';
// DAJC official-source registry (law gazettes/legal databases, official publishers only). Reused, not duplicated:
// it fills the official-first pass for a jurisdiction that has no curated or configured authority domain.
import { officialLegalHosts } from '../../config/driving-ban-sources/official-legal-sources.mjs';

export const MIN_PRIMARY_ITEMS_BEFORE_FALLBACK = 3;
export const PRIMARY_TIER = 'official';
export const SECONDARY_TIER = 'industry';

// DAJC's own sites are never a source. Search engines rank the DAJC archive
// highly for Weekly-style queries: in the W44 run about 40 % of all Search
// hits were dajc.eu editions, crowding out real notices.
export const OWN_PUBLICATION_DOMAINS = ['dajc.eu', 'dajc.cz'];

function hostOf(url) {
  return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
}

export function isOwnPublication(url) {
  try {
    const host = hostOf(url);
    return OWN_PUBLICATION_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
  } catch { return false; }
}

const sourceHostsByCode = new Map();
const knownAuthorities = new Set();
for (const source of oversizeSources) {
  for (const url of [source.url, source.feedUrl, ...(source.htmlUrls || [])].filter(Boolean)) {
    try {
      const host = hostOf(url);
      knownAuthorities.add(host);
      if (!sourceHostsByCode.has(source.country)) sourceHostsByCode.set(source.country, new Set());
      sourceHostsByCode.get(source.country).add(host);
    } catch { /* An invalid legacy endpoint cannot make an unknown site official. */ }
  }
}
for (const domains of Object.values(officialAuthorityDomains)) {
  for (const domain of domains) knownAuthorities.add(domain);
}
for (const hosts of Object.values(officialLegalHosts)) {
  for (const host of hosts) knownAuthorities.add(host);
}

/**
 * Official authority domains for the given coverage codes, for the
 * official-first Search pass: curated authorities first, then configured
 * official sources (police feeds excluded - they rarely carry permit or route
 * notices). Deduplicated; a parent domain makes its subdomains redundant.
 */
export function officialDomainsFor(codes = [], max = 20) {
  const ordered = [];
  for (const code of codes) ordered.push(...(officialAuthorityDomains[code] || []));
  const covered = new Set(codes.filter((code) => (officialAuthorityDomains[code] || []).length));
  for (const code of codes) {
    const police = new Set(oversizeSources.filter((s) => s.country === code && s.type === 'police').flatMap((s) => [s.url, s.feedUrl]).filter(Boolean).map(hostOf));
    for (const host of sourceHostsByCode.get(code) || []) if (!police.has(host)) { ordered.push(host); covered.add(code); }
  }
  // Every tracked jurisdiction gets at least one official domain: its official law gazette from the registry.
  for (const code of codes) if (!covered.has(code)) ordered.push(...(officialLegalHosts[code] || []));
  const unique = [...new Set(ordered)];
  const kept = unique.filter((d) => !unique.some((other) => other !== d && d.endsWith('.' + other)));
  return kept.slice(0, max);
}

export function isOfficialPublisher(url) {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    if (knownAuthorities.has(host) || [...knownAuthorities].some(d => host.endsWith('.' + d))) return true;
    // Common European government domains are recognized; an arbitrary
    // .eu/.com transport blog does not become a public authority.
    return /(?:^|\.)(?:gov|gouv|gv|government|bund|admin)\.[a-z.]+$/.test(host) ||
      /(?:^|\.)(?:gov\.uk|gov\.cz|gov\.pl|gov\.sk|gov\.hu|gov\.ro|gov\.si|gov\.hr|gov\.ie|gov\.gr|gov\.al|gov\.mt|gov\.cy|gov\.ua)$/.test(host);
  } catch { return false; }
}

export function sourceTier(url) {
  return isOfficialPublisher(url) ? PRIMARY_TIER : SECONDARY_TIER;
}

export function needsSecondaryDiscovery(primaryCount, threshold = MIN_PRIMARY_ITEMS_BEFORE_FALLBACK) {
  // "few" is a DISCOVERY expansion trigger, not a publication minimum or
  // a licence to relax editorial/critical-news/Driving Bans safety gates.
  return Number.isFinite(primaryCount) && primaryCount < threshold;
}

// High-consequence changes cannot be presented as binding law on a media
// citation alone. An industry report may still be cited as a report, with
// transparent attribution, without demanding independent corroboration for
// routine operator/technology/market intelligence.
export const REGULATORY_TYPES = new Set([
  'permit_change', 'permit_system', 'escort_requirement', 'police_escort',
  'border_restriction', 'bridge_restriction', 'tunnel_restriction',
  'route_restriction', 'road_closure', 'roadworks',
]);

export function secondaryAttribution(finding) {
  if (finding?.sourceTier !== SECONDARY_TIER) return null;
  return REGULATORY_TYPES.has(finding.type)
    ? 'Industry report — regulatory/route conditions require confirmation with the competent authority'
    : 'Industry report — not an official authority notice';
}
