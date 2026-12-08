import { coverageName, corridorOnlyJurisdictions, isTrackedJurisdiction } from '../../../../config/europe-coverage.mjs';
import { hostAllowed } from './safe-fetch.mjs';

/**
 * Where research looks for each tracked jurisdiction. Starting points are the
 * sources the registry already relies on (canonical.json), the PRIMARY entries of
 * the Source Registry (PR #81), its official seeds, the official authority domains
 * and the official law gazettes. Web search only adds candidate URLs on those
 * official hosts; anything else is discarded.
 */

const hostOf = url => { try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return null; } };
const stripFragment = url => { try { const u = new URL(url); u.hash = ''; return u.href; } catch { return url; } };

// Search terms in the official languages; an untranslated jurisdiction is searched in English only.
const LOCAL_TERMS = {
  AT: 'Lkw Fahrverbot', DE: 'Lkw Fahrverbot', CH: 'Lastwagen Fahrverbot Sonntagsfahrverbot', LI: 'Lastwagen Fahrverbot', LU: 'interdiction de circulation poids lourds',
  FR: 'interdiction de circulation poids lourds', BE: 'rijverbod vrachtwagens interdiction de circulation poids lourds', MC: 'interdiction de circulation poids lourds',
  IT: 'divieti di circolazione mezzi pesanti calendario', SM: 'divieti di circolazione mezzi pesanti', ES: 'restricciones a la circulación camiones', AD: 'restriccions circulació camions',
  PT: 'restrições à circulação veículos pesados', CZ: 'zákaz jízdy nákladních vozidel', SK: 'zákaz jazdy nákladných vozidiel', PL: 'zakaz ruchu pojazdów ciężarowych',
  HU: 'tehergépjármű forgalomkorlátozás hétvégi', SI: 'omejitev prometa tovornih vozil', HR: 'zabrana prometa teretnih vozila', RO: 'restricții de circulație camioane',
  BG: 'ограничение движение тежкотоварни', GR: 'απαγόρευση κυκλοφορίας φορτηγών', RS: 'zabrana saobraćaja teretnih vozila', ME: 'zabrana saobraćaja teretnih vozila',
  BA: 'zabrana saobraćaja teretnih vozila', MK: 'забрана сообраќај товарни возила', NL: 'rijverbod vrachtwagens', DK: 'kørselsforbud lastbiler', SE: 'trafikförbud tung lastbil',
  NO: 'kjøreforbud tunge kjøretøy', FI: 'raskaan liikenteen ajokielto', EE: 'raskeveokite liikluspiirang', LV: 'kravas transporta satiksmes ierobežojumi', LT: 'sunkiasvorių transporto priemonių eismo ribojimai',
  UA: 'обмеження руху вантажних автомобілів', TR: 'ağır vasıta trafik yasağı otoyol', RU: 'ограничение движения грузовых автомобилей трасса', KZ: 'ограничение движения грузового транспорта трасса',
};

/**
 * Hosts research may use per jurisdiction: the authority domains first, then each
 * official law-gazette host they do not already cover. Driving Bans research only;
 * the Oversize search list (official-authority-domains.mjs) is not changed.
 */
export function mergeResearchDomains(authorityDomains, legalHosts = {}) {
  const codes = [...new Set([...Object.keys(authorityDomains), ...Object.keys(legalHosts)])];
  return Object.freeze(Object.fromEntries(codes.map(code => {
    const base = authorityDomains[code] || [];
    return [code, Object.freeze([...base, ...(legalHosts[code] || []).filter(host => !hostAllowed(host, base))])];
  })));
}

// Catalog entries research fetches: legal evidence, machine interfaces, and official seeds that are static
// HTML or PDF (a seed read by a person, such as a JavaScript application, only contributes its host).
const researchable = entry => ['LEGAL_EVIDENCE', 'MACHINE_INTERFACE'].includes(entry.evidence_use) || (entry.evidence_use === 'OFFICIAL_SEED' && entry.acquisition?.method === 'HTML_PDF');

/**
 * Research target for one jurisdiction: known sources and the hosts research may fetch from.
 * Official seeds come first: they are the few curated places where the next period starts
 * (for example the 2027 version of an act), and the document limit would otherwise cut them.
 */
export function researchTarget(code, { rawCanonical, catalogEntries = [], authorityDomains = {} }) {
  if (!isTrackedJurisdiction(code)) throw new Error(`Untracked jurisdiction ${code}`);
  const sources = new Map(rawCanonical.sources.map(source => [source.source_id, source]));
  const used = new Set(rawCanonical.rules.filter(rule => rule.jurisdiction === code).flatMap(rule => [rule.source_id, ...(rule.evidence_ids || [])]));
  for (const id of rawCanonical.jurisdiction_reviews?.[code]?.source_ids || []) used.add(id);
  const own = catalogEntries.filter(entry => entry.jurisdiction === code && entry.role === 'PRIMARY' && entry.url);
  const seeds = own.filter(entry => entry.evidence_use === 'OFFICIAL_SEED');
  const known = [];
  const has = url => known.some(item => stripFragment(item.url) === stripFragment(url));
  const fromCatalog = entry => ({ url: entry.url, source_id: entry.source_id, authority: entry.authority, role: 'PRIMARY', origin: entry.evidence_use === 'OFFICIAL_SEED' ? 'OFFICIAL_SEED' : 'SOURCE_REGISTRY', content_sha256: entry.content_sha256 ?? null, licence: entry.licence, rights: entry.rights });
  for (const entry of seeds.filter(researchable)) known.push(fromCatalog(entry));
  for (const id of used) {
    const source = sources.get(id);
    if (source?.role !== 'PRIMARY') continue;
    // A registry source keeps its identity even when a seed points at the same page.
    const seedIndex = known.findIndex(item => item.origin === 'OFFICIAL_SEED' && stripFragment(item.url) === stripFragment(source.url));
    if (seedIndex >= 0) known.splice(seedIndex, 1);
    known.push({ url: source.url, source_id: source.source_id, authority: source.authority, role: 'PRIMARY', origin: 'REGISTRY', content_sha256: source.content_sha256 ?? null });
  }
  for (const entry of own) if (entry.evidence_use !== 'OFFICIAL_SEED' && researchable(entry) && !has(entry.url)) known.push(fromCatalog(entry));
  const allowedHosts = [...new Set([...(authorityDomains[code] || []), ...known.map(item => hostOf(item.url)), ...seeds.map(entry => hostOf(entry.url))].filter(Boolean))];
  return { jurisdiction: code, name: coverageName(code), corridor_only: corridorOnlyJurisdictions.includes(code), known, allowedHosts, searchDomains: allowedHosts.slice(0, 20) };
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Short keyword queries; the search engine never receives customer data. */
export function searchQueries(target, window) {
  const months = [...new Set([window.from, window.to].map(date => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`))].join(' ');
  const scope = target.corridor_only ? ' motorway main road corridor' : '';
  const english = `${target.name} HGV truck driving ban${scope} ${months} official`;
  const local = LOCAL_TERMS[target.jurisdiction];
  return [english, ...(local ? [`${local} ${window.from.slice(0, 4)}${scope}`] : []), `${target.name} public holidays ${window.from.slice(0, 4)} truck restrictions`];
}

/**
 * Candidate documents for one jurisdiction. Registry sources are always re-checked
 * (their availability matters even when no search provider is configured).
 */
export async function discoverDocuments(target, { orchestrator = null, window, maxDocuments = 6, leadUrls = [], useSearch = true }) {
  const items = [], discarded = [], seen = new Set(), errors = [];
  const add = item => {
    const url = stripFragment(item.url);
    if (seen.has(url)) return;
    seen.add(url);
    if (!hostAllowed(hostOf(url) ?? '', target.allowedHosts)) { discarded.push({ url, reason: 'NOT_AN_ALLOWED_OFFICIAL_HOST' }); return; }
    if (items.length < maxDocuments) items.push({ ...item, url, state: 'DISCOVERED' });
  };
  // A lead is a URL, or { url, parts, title } for one act published as several official documents.
  for (const lead of leadUrls) {
    if (typeof lead === 'string') { add({ url: lead, origin: 'LEAD', role: 'PRIMARY', source_id: null, authority: null }); continue; }
    const parts = (lead.parts ?? []).map(stripFragment);
    if (!parts.length || !parts.every(url => hostAllowed(hostOf(url) ?? '', target.allowedHosts))) { discarded.push({ url: lead.url, reason: 'NOT_AN_ALLOWED_OFFICIAL_HOST' }); continue; }
    add({ url: lead.url ?? parts[0], parts, title: lead.title ?? null, origin: 'LEAD', role: 'PRIMARY', source_id: null, authority: null });
  }
  for (const item of target.known) add(item);
  if (useSearch && orchestrator && items.length < maxDocuments) {
    try {
      const result = await orchestrator.run('discover', { queries: searchQueries(target, window), domains: target.searchDomains, maxResults: 10 }, { purpose: 'official source discovery', subject: target.jurisdiction, dataClass: 'public-legal' });
      for (const hit of result.results) add({ url: hit.url, title: hit.title, origin: 'SEARCH', role: 'PRIMARY', source_id: null, authority: hostOf(hit.url), search_provider: result.provider });
    } catch (error) {
      errors.push({ stage: 'discover', error: error.name, message: error.message });
      if (error.name === 'BudgetExceededError') throw error;
    }
  }
  return { items, discarded, errors };
}
