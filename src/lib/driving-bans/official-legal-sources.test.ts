import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dajcEuropeCoverage } from '../../../config/europe-coverage.mjs';
import { officialAuthorityDomains } from '../../../config/official-authority-domains.mjs';
import { canonicalDrivingBans, getDrivingBansSnapshot } from '../../../config/driving-ban-calendars/runtime.mjs';
import { buildDrivingBanVerificationPlan } from '../../../config/driving-ban-calendars/verification.mjs';
import { drivingBanSourceCatalog, buildDrivingBanSourceCatalog, drivingBanResearchDomains } from '../../../config/driving-ban-sources/index.mjs';
import {
  officialLegalPublishers, officialLegalHosts, officialSeedDocuments, discoverySignposts, OFFICIAL_SOURCES_CHECKED_ON,
} from '../../../config/driving-ban-sources/official-legal-sources.mjs';
import { buildSourceCatalog, isPublisherHost, validateSourceCatalog, NON_OFFICIAL_LEGAL_HOSTS } from './source-registry.mjs';
import { discoverDocuments, mergeResearchDomains, researchTarget } from './research/discovery.mjs';
import { checkUrl } from './research/safe-fetch.mjs';

const catalog = drivingBanSourceCatalog;
const raw = () => JSON.parse(readFileSync(new URL('../../../data/driving-bans/canonical.json', import.meta.url), 'utf8'));
const target = (code: string, entries: any[] = catalog.entries) => researchTarget(code, { rawCanonical: raw(), catalogEntries: entries, authorityDomains: drivingBanResearchDomains });
const mutate = (change: (copy: any) => void) => { const copy = structuredClone(catalog); change(copy); return () => validateSourceCatalog(copy, dajcEuropeCoverage); };
const row = (copy: any, code: string) => copy.jurisdictions.find((item: any) => item.jurisdiction === code);
const seed = (copy: any, id: string) => copy.entries.find((item: any) => item.source_id === id);
// Jurisdictions that had neither an authority domain nor a law gazette before this change.
const WITHOUT_OFFICIAL_HOST = ['AM', 'AZ', 'BA', 'BY', 'GE', 'KZ', 'MK', 'RU', 'XK'];
const WINDOW = { from: '2027-01-01', to: '2027-12-31' };

describe('Official law gazettes for Driving Bans research', () => {
  it('gives every tracked jurisdiction except CY an official law-gazette host, including the nine that had none', () => {
    const codes = dajcEuropeCoverage.map(([code]) => code);
    expect(Object.keys(officialLegalPublishers).every(code => codes.includes(code))).toBe(true);
    expect(catalog.summary.without_legal_publisher).toEqual(['CY']);
    for (const code of WITHOUT_OFFICIAL_HOST) {
      expect(officialAuthorityDomains[code], code).toBeUndefined();
      expect(drivingBanResearchDomains[code].length, code).toBeGreaterThan(0);
      const researched = target(code);
      expect(researched.allowedHosts, code).toEqual(expect.arrayContaining(officialLegalHosts[code]));
      expect(researched.searchDomains, code).toEqual(expect.arrayContaining(officialLegalHosts[code]));
    }
  });

  it('keeps the Oversize search list unchanged and adds only hosts the authority domains do not cover', () => {
    for (const code of WITHOUT_OFFICIAL_HOST) expect(Object.keys(officialAuthorityDomains)).not.toContain(code);
    expect(officialAuthorityDomains.CZ).toEqual(['rsd.cz', 'gov.cz', 'dopravniinfo.cz', 'mytocz.eu', 'czechtoll.cz']);
    // e-sbirka.gov.cz is already covered by gov.cz, so the CZ list does not grow.
    expect(drivingBanResearchDomains.CZ).toEqual(officialAuthorityDomains.CZ);
    expect(drivingBanResearchDomains.DE).toEqual([...officialAuthorityDomains.DE, 'gesetze-im-internet.de']);
    expect(mergeResearchDomains({ XX: ['gov.xx'] }, { XX: ['law.gov.xx', 'gazette.xx'], YY: ['laws.yy'] })).toEqual({ XX: ['gov.xx', 'gazette.xx'], YY: ['laws.yy'] });
    for (const [code] of dajcEuropeCoverage) expect((drivingBanResearchDomains[code] || []).length, code).toBeLessThanOrEqual(20);
  });

  it('discards non-official hosts, look-alikes and signposts, and accepts the official gazette', async () => {
    const am = target('AM');
    const found = await discoverDocuments(am, { window: WINDOW, useSearch: false, leadUrls: [
      'https://www.arlis.am/hy/acts/1',
      'https://grok.example/share/am-truck-bans',
      'https://arlis.am.evil.example/act',
      'https://evilarlis.am/act',
      'https://n-lex.europa.eu/n-lex/',
      'https://www.cylaw.org/nomoi/enop/non-ind/2000_1_1/full.html',
    ] });
    expect(found.items.map((item: any) => item.url)).toEqual(['https://www.arlis.am/hy/acts/1']);
    expect(found.discarded.map((item: any) => item.reason)).toEqual(Array(5).fill('NOT_AN_ALLOWED_OFFICIAL_HOST'));
    expect(() => checkUrl('http://www.arlis.am/hy/', am.allowedHosts)).toThrow(/https/);
    expect(() => checkUrl('https://user:secret@arlis.am/', am.allowedHosts)).toThrow(/Credentials/);
    expect(() => checkUrl('https://arlis.am.evil.example/', am.allowedHosts)).toThrow(/not an allowed/);
    // A dot-segment path cannot leave the official host: the URL is normalised before the host check.
    expect(checkUrl('https://arlis.am/../../etc/passwd', am.allowedHosts).href).toBe('https://arlis.am/etc/passwd');
    expect(() => checkUrl('https://arlis.am@evil.example/', am.allowedHosts)).toThrow();
  });

  it('accepts only specific law-gazette host names', () => {
    for (const host of ['bopa.ad', 'e-sbirka.gov.cz', 'gzk.rks-gov.net', 'slvesnik.com.mk']) expect(isPublisherHost(host), host).toBe(true);
    for (const host of ['gov.cz', 'com.mk', 'co.uk', 'BOPA.AD', 'http://bopa.ad', 'bopa.ad/', 'bopa.ad:8443', '../etc/passwd', 'gov.cz/../evil.example', '127.0.0.1', 'localhost', '', 'bopa..ad'])
      expect(isPublisherHost(host), host).toBe(false);
    for (const list of Object.values(officialLegalPublishers) as any[]) for (const item of list) expect(isPublisherHost(item.host), item.host).toBe(true);
  });

  it('rejects private compilations, third-party hosts, path-like hosts and duplicate hosts as law gazettes', () => {
    expect(mutate(c => { row(c, 'CZ').official_legal_publishers.push({ host: 'zakonyprolidi.cz', publisher: 'x', kind: 'LEGAL_DATABASE', reachability: null }); })).toThrow(/not an official legal publisher/);
    expect(mutate(c => { row(c, 'LI').official_legal_publishers.push({ host: 'trafficban.com', publisher: 'x', kind: 'LEGAL_DATABASE', reachability: null }); })).toThrow(/not an official legal publisher/);
    expect(mutate(c => { row(c, 'CY').official_legal_publishers.push({ host: 'cylaw.org', publisher: 'x', kind: 'LEGAL_DATABASE', reachability: null }); })).toThrow(/not an official legal publisher/);
    expect(mutate(c => { row(c, 'CZ').official_legal_publishers[0].host = 'e-sbirka.gov.cz/../../evil'; })).toThrow();
    expect(mutate(c => { row(c, 'CZ').official_legal_publishers[0].host = 'gov.cz'; })).toThrow();
    expect(mutate(c => { row(c, 'SK').official_legal_publishers.push({ ...row(c, 'CZ').official_legal_publishers[0] }); })).toThrow(/exactly one jurisdiction/);
    expect(mutate(c => { row(c, 'CZ').official_legal_publishers[0].contact = 'x'; })).toThrow();
    for (const host of NON_OFFICIAL_LEGAL_HOSTS) for (const list of Object.values(officialLegalHosts) as string[][]) expect(list).not.toContain(host);
  });

  it('records reachability honestly: a host that did not answer stays null, never a guessed status', () => {
    const unanswered = Object.entries(officialLegalPublishers).flatMap(([code, list]: any) => list.filter((item: any) => item.reachability === null).map((item: any) => `${code}:${item.host}`));
    expect(unanswered).toEqual(['BG:dv.parliament.bg', 'DE:gesetze-im-internet.de', 'MK:slvesnik.com.mk', 'RO:legislatie.just.ro', 'RU:pravo.gov.ru', 'SI:uradni-list.si']);
    for (const list of Object.values(officialLegalPublishers) as any[]) for (const item of list) if (item.reachability) {
      expect(item.reachability.checked_at).toBe(OFFICIAL_SOURCES_CHECKED_ON);
      expect(Number.isInteger(item.reachability.http_status)).toBe(true);
    }
  });
});

describe('Official seeds for the 2027 review', () => {
  it('are official PRIMARY pages that answered, never legal evidence and never a ban', () => {
    const seeds = catalog.entries.filter((entry: any) => entry.origin.includes('OFFICIAL_SEED'));
    expect(seeds.map((entry: any) => entry.source_id)).toEqual(officialSeedDocuments.map((item: any) => item.source_id));
    for (const entry of seeds) {
      expect(entry.evidence_use).toBe('OFFICIAL_SEED');
      expect(entry.role).toBe('PRIMARY');
      expect(entry.url).toMatch(/^https:\/\//);
      expect(entry.url_reachability).toEqual({ checked_at: OFFICIAL_SOURCES_CHECKED_ON, http_status: 200 });
      expect(entry.categories).toEqual([]);
      expect(entry.restriction_classes).toEqual([]);
      expect(entry.blockers.join(' ')).toMatch(/not read for rules/);
      expect(row(catalog, entry.jurisdiction).legal_evidence_source_ids).not.toContain(entry.source_id);
    }
    expect(JSON.stringify([officialLegalPublishers, officialSeedDocuments, discoverySignposts])).not.toMatch(/NO_BAN|ban_state|verification_state|PRIMARY_VERIFIED|"schedule"/);
  });

  it('do not change which jurisdictions lack legal evidence', () => {
    const without = buildSourceCatalog({ canonical: canonicalDrivingBans, identities: dajcEuropeCoverage, authorityDomains: officialAuthorityDomains });
    const withSeeds = buildSourceCatalog({ canonical: canonicalDrivingBans, identities: dajcEuropeCoverage, authorityDomains: officialAuthorityDomains, legalPublishers: officialLegalPublishers, officialSeeds: [...officialSeedDocuments], discoverySignposts: [...discoverySignposts] });
    expect(withSeeds.summary.without_legal_evidence).toEqual(without.summary.without_legal_evidence);
    for (const code of WITHOUT_OFFICIAL_HOST) expect(catalog.summary.without_legal_evidence).toContain(code);
  });

  it('point CZ at the official e-Sbírka, including the version in force from 2027-01-01', () => {
    const cz = catalog.entries.filter((entry: any) => entry.jurisdiction === 'CZ' && entry.evidence_use === 'OFFICIAL_SEED');
    expect(cz.map((entry: any) => entry.url)).toEqual(['https://e-sbirka.gov.cz/sb/2000/361/2027-01-01', 'https://e-sbirka.gov.cz/sb/2000/245/2026-05-13']);
    for (const entry of cz) expect(new URL(entry.url).hostname).not.toMatch(/zakonyprolidi/);
    expect(cz[0].blockers.join(' ')).toMatch(/UNVERIFIED: whether § 43 changes/);
  });

  it('fail validation when a seed claims evidence, a ban, a third-party host or an unanswered URL', () => {
    const id = 'seed:de-balm-sunday-holiday-ban';
    expect(mutate(c => { seed(c, id).evidence_use = 'LEGAL_EVIDENCE'; })).toThrow(/OFFICIAL_SEED/);
    expect(mutate(c => { seed(c, id).origin = ['CANONICAL', 'OFFICIAL_SEED']; })).toThrow(/OFFICIAL_SEED/);
    expect(mutate(c => { seed(c, id).restriction_classes = ['LEGAL_DRIVING_BAN']; })).toThrow(/must not claim/);
    expect(mutate(c => { seed(c, id).categories = ['STATUTORY_WEEKEND_HOLIDAY']; })).toThrow(/must not claim/);
    expect(mutate(c => { seed(c, id).url_reachability = { checked_at: '2026-12-06', http_status: 404 }; })).toThrow(/answered/);
    expect(mutate(c => { seed(c, id).url = null; })).toThrow(/answered/);
    expect(mutate(c => { seed(c, id).role = 'SECONDARY'; })).toThrow(/answered/);
    expect(mutate(c => { seed(c, id).url = 'https://www.trafficban.com/de'; })).toThrow(/third-party/);
    expect(mutate(c => { seed(c, id).url = 'https://de.trafficban.com/de'; })).toThrow(/third-party/);
    expect(mutate(c => { seed(c, id).url = 'https://www.zakonyprolidi.cz/cs/2000-361'; })).toThrow(/third-party/);
    expect(mutate(c => { seed(c, id).url = 'http://www.balm.bund.de/'; })).toThrow();
    expect(mutate(c => { seed(c, id).source_id = 'seed:../../etc/passwd'; })).toThrow();
    expect(mutate(c => { seed(c, id).source_id = 'de-balm'; })).toThrow(/seed: prefix/);
  });

  it('start research with the fetchable seed and leave JavaScript-only seeds to a person', () => {
    const de = target('DE');
    expect(de.known[0]).toMatchObject({ source_id: 'seed:de-balm-sunday-holiday-ban', origin: 'OFFICIAL_SEED', role: 'PRIMARY' });
    expect(de.known.filter((item: any) => item.origin === 'REGISTRY').map((item: any) => item.source_id).slice(0, 2)).toEqual(['de-stvo30', 'de-ferienreisev']);
    const cz = target('CZ');
    // Registry identities only, including the e-Sbírka versions in force on 1 Jan 2027 re-read on 2026-12-08.
    expect(cz.known.map((item: any) => item.source_id)).toEqual(['cz-361', 'cz-245', 'cz-361-esb-2027-01-01', 'cz-245-esb-2027-01-01']);
    expect(cz.known.every((item: any) => item.origin === 'REGISTRY')).toBe(true);
    expect(cz.allowedHosts).toContain('e-sbirka.gov.cz');
    // A seed never takes over a registry identity that points at the same page.
    const duplicate = { ...structuredClone(seed(catalog, 'seed:de-balm-sunday-holiday-ban')), source_id: 'seed:de-stvo30-copy', url: canonicalDrivingBans.sources.find((s: any) => s.source_id === 'de-stvo30').url };
    const merged = target('DE', [...catalog.entries, duplicate]);
    expect(merged.known.filter((item: any) => item.url === duplicate.url).map((item: any) => `${item.origin}:${item.source_id}`)).toEqual(['REGISTRY:de-stvo30']);
  });
});

describe('Discovery signposts and AI overviews', () => {
  it('are leads only: never a catalog entry, never PRIMARY, never an allowed research host', () => {
    expect(catalog.discovery_signposts.map((item: any) => item.id)).toEqual(['n-lex', 'e-justice', 'itf-oecd', 'unece', 'third-party-compilations', 'ai-overviews']);
    for (const signpost of catalog.discovery_signposts) {
      expect(signpost.use).toBe('DISCOVERY_LEAD');
      expect(catalog.entries.some((entry: any) => entry.source_id === signpost.id || (signpost.url && entry.url === signpost.url))).toBe(false);
      if (!signpost.url) continue;
      const host = new URL(signpost.url).hostname.replace(/^www\./, '');
      for (const [code] of dajcEuropeCoverage) expect(target(code).allowedHosts.some((allowed: string) => host === allowed || host.endsWith(`.${allowed}`)), `${code}:${host}`).toBe(false);
    }
    expect(catalog.discovery_signposts.find((item: any) => item.id === 'ai-overviews')).toMatchObject({ url: null, url_reachability: null });
  });

  it('fail validation when a signpost becomes evidence or an allowed host', () => {
    expect(mutate(c => { c.discovery_signposts[0].use = 'LEGAL_EVIDENCE'; })).toThrow();
    expect(mutate(c => { c.discovery_signposts[0].url = 'http://n-lex.europa.eu/'; })).toThrow();
    expect(mutate(c => { row(c, 'AT').official_legal_publishers.push({ host: 'n-lex.europa.eu', publisher: 'x', kind: 'LEGAL_DATABASE', reachability: null }); })).toThrow(/Signpost n-lex/);
    expect(mutate(c => { c.discovery_signposts[0].role = 'PRIMARY'; })).toThrow();
  });
});

describe('No rule, no NO_BAN', () => {
  it('building the catalog and the verification plan leaves canonical.json, the snapshot and the 2027 states untouched', () => {
    const before = readFileSync(new URL('../../../data/driving-bans/canonical.json', import.meta.url), 'utf8');
    const at = new Date('2027-01-04T10:00:00Z');
    const view = JSON.stringify(getDrivingBansSnapshot(at));
    buildDrivingBanSourceCatalog('2026-12-06T00:00:00.000Z');
    const plan = buildDrivingBanVerificationPlan(new Date('2026-12-06T10:00:00Z'));
    expect(readFileSync(new URL('../../../data/driving-bans/canonical.json', import.meta.url), 'utf8')).toBe(before);
    expect(JSON.stringify(getDrivingBansSnapshot(at))).toBe(view);
    expect(plan.policy.incomplete).toMatch(/Never infer NO_BAN/);
    expect(plan.policy.leads).toMatch(/AI-generated overviews/);
    expect(plan.discovery_signposts.every((item: any) => item.use === 'DISCOVERY_LEAD')).toBe(true);
    const cz = plan.jurisdictions.find((item: any) => item.jurisdiction === 'CZ');
    expect(cz.official_source_seeds.map((item: any) => item.source_id)).toContain('seed:cz-esbirka-361-2000-from-2027');
    expect(cz.official_legal_publishers[0]).toMatchObject({ host: 'e-sbirka.gov.cz', answered_when_checked: true });
    for (const code of WITHOUT_OFFICIAL_HOST) expect(plan.jurisdictions.find((item: any) => item.jurisdiction === code).official_legal_publishers.length, code).toBeGreaterThan(0);
  });
});
