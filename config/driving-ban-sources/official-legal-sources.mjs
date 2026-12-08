// Official law gazettes and legal databases per DAJC coverage code
// (config/europe-coverage.mjs), official starting points for the 2027 research,
// and discovery signposts. Metadata only:
// - nothing here is a rule, a ban, a NO_BAN state or a verification. A 2027 rule
//   still needs an imported official document and a human review (or the PDF
//   gate where it applies); an empty search never becomes NO_BAN;
// - only official publishers are listed. Private compilations (for example
//   zakonyprolidi.cz or cylaw.org), automobile clubs, chambers of commerce and
//   AI overviews are discovery leads at most and never widen the hosts research
//   may fetch from;
// - a URL is recorded only when it answered on the date checked; a host that did
//   not answer from the DAJC build environment keeps reachability null
//   (UNVERIFIED), it is not dropped;
// - the Oversize Weekly search list (config/official-authority-domains.mjs) stays
//   unchanged; Weekly only recognises these hosts as official publishers and uses
//   them for the official-first pass of a jurisdiction without any other
//   official domain (scripts/lib/source-policy.mjs).
//
// Field vocabulary lives in src/lib/driving-bans/source-registry.mjs.

export const OFFICIAL_SOURCES_CHECKED_ON = '2026-12-06';
const answered = http_status => ({ checked_at: OFFICIAL_SOURCES_CHECKED_ON, http_status });
const UNANSWERED = null;
const publisher = (host, name, kind, reachability) => Object.freeze({ host, publisher: name, kind, reachability });
const GAZETTE = 'OFFICIAL_GAZETTE', DATABASE = 'LEGAL_DATABASE';

/**
 * Official publishers of legislation. `host` is matched like an authority domain
 * (the host itself, www. and its subdomains). Jurisdictions not listed (CY) have
 * no verified law-gazette host yet; their authority domains still apply.
 */
export const officialLegalPublishers = Object.freeze({
  AD: [publisher('bopa.ad', "Butlletí Oficial del Principat d'Andorra (BOPA)", GAZETTE, answered(200))],
  AL: [publisher('qbz.gov.al', 'Qendra e Botimeve Zyrtare (Official Publications Centre)', GAZETTE, answered(200))],
  AM: [publisher('arlis.am', 'ARLIS – Armenian Legal Information System', DATABASE, answered(200))],
  AT: [publisher('ris.bka.gv.at', 'RIS – Rechtsinformationssystem des Bundes (BKA)', DATABASE, answered(200))],
  AZ: [publisher('e-qanun.az', 'Unified Electronic Database of Normative Legal Acts (Ministry of Justice)', DATABASE, answered(200))],
  BA: [publisher('sluzbenilist.ba', 'Službeni glasnik BiH (Official Gazette of Bosnia and Herzegovina)', GAZETTE, answered(200))],
  BE: [publisher('ejustice.just.fgov.be', 'Moniteur belge / Belgisch Staatsblad (FPS Justice)', GAZETTE, answered(200))],
  BG: [publisher('dv.parliament.bg', 'Държавен вестник (State Gazette, National Assembly)', GAZETTE, UNANSWERED)],
  BY: [publisher('pravo.by', 'National Legal Internet Portal of the Republic of Belarus', DATABASE, answered(200))],
  CH: [publisher('fedlex.admin.ch', 'Fedlex – Publikationsplattform für das Bundesrecht', DATABASE, answered(200))],
  CZ: [publisher('e-sbirka.gov.cz', 'e-Sbírka – Sbírka zákonů a mezinárodních smluv (Ministerstvo vnitra)', GAZETTE, answered(200))],
  DE: [
    publisher('gesetze-im-internet.de', 'Gesetze im Internet (Bundesministerium der Justiz)', DATABASE, UNANSWERED),
    publisher('recht.bund.de', 'Bundesgesetzblatt (recht.bund.de)', GAZETTE, answered(200)),
  ],
  DK: [publisher('retsinformation.dk', 'Retsinformation (Civilstyrelsen)', DATABASE, answered(200))],
  EE: [publisher('riigiteataja.ee', 'Riigi Teataja (State Gazette)', GAZETTE, answered(200))],
  ES: [publisher('boe.es', 'Boletín Oficial del Estado (BOE)', GAZETTE, answered(200))],
  FI: [publisher('finlex.fi', 'Finlex (Ministry of Justice)', DATABASE, answered(200))],
  FR: [publisher('legifrance.gouv.fr', 'Légifrance', DATABASE, answered(403))],
  GE: [publisher('matsne.gov.ge', 'Legislative Herald of Georgia (Matsne)', GAZETTE, answered(200))],
  GR: [publisher('et.gr', 'Εθνικό Τυπογραφείο – ΦΕΚ (National Printing House)', GAZETTE, answered(200))],
  HR: [publisher('narodne-novine.nn.hr', 'Narodne novine (Official Gazette)', GAZETTE, answered(200))],
  HU: [
    publisher('njt.jog.gov.hu', 'Nemzeti Jogszabálytár', DATABASE, answered(200)),
    publisher('magyarkozlony.hu', 'Magyar Közlöny (Official Gazette)', GAZETTE, answered(200)),
  ],
  IE: [publisher('irishstatutebook.ie', 'Irish Statute Book (Office of the Attorney General)', DATABASE, answered(200))],
  IS: [
    publisher('althingi.is', 'Alþingi – Lagasafn (law collection)', DATABASE, answered(403)),
    publisher('island.is', 'Stjórnartíðindi (Official Journal) on Ísland.is', GAZETTE, answered(200)),
  ],
  IT: [
    publisher('gazzettaufficiale.it', 'Gazzetta Ufficiale della Repubblica Italiana', GAZETTE, answered(200)),
    publisher('normattiva.it', 'Normattiva', DATABASE, answered(200)),
  ],
  KZ: [publisher('adilet.zan.kz', 'Әділет – Legal information system (Institute of Legislation, Ministry of Justice)', DATABASE, answered(200))],
  LI: [publisher('gesetze.li', 'Lilex – Gesetzesdatenbank des Fürstentums Liechtenstein', DATABASE, answered(200))],
  LT: [publisher('e-tar.lt', 'Teisės aktų registras (Register of Legal Acts)', GAZETTE, answered(403))],
  LU: [publisher('legilux.public.lu', 'Legilux – Journal officiel du Grand-Duché', GAZETTE, answered(200))],
  LV: [publisher('likumi.lv', 'Likumi.lv (Latvijas Vēstnesis)', DATABASE, answered(200))],
  MC: [publisher('legimonaco.mc', 'Legimonaco', DATABASE, answered(200))],
  MD: [publisher('legis.md', 'Registrul de stat al actelor juridice (Ministry of Justice)', DATABASE, answered(403))],
  ME: [publisher('sluzbenilist.me', 'Službeni list Crne Gore (Official Gazette)', GAZETTE, answered(200))],
  MK: [publisher('slvesnik.com.mk', 'Службен весник на Република Северна Македонија (Official Gazette)', GAZETTE, UNANSWERED)],
  MT: [publisher('legislation.mt', 'Legislation Malta', DATABASE, answered(200))],
  NL: [publisher('wetten.overheid.nl', 'Wetten.nl (overheid.nl)', DATABASE, answered(200))],
  NO: [publisher('lovdata.no', 'Lovdata – Norsk Lovtidend', GAZETTE, answered(200))],
  PL: [
    publisher('dziennikustaw.gov.pl', 'Dziennik Ustaw (Journal of Laws)', GAZETTE, answered(200)),
    publisher('isap.sejm.gov.pl', 'ISAP – Internetowy System Aktów Prawnych (Sejm)', DATABASE, answered(403)),
  ],
  PT: [publisher('diariodarepublica.pt', 'Diário da República', GAZETTE, answered(200))],
  RO: [publisher('legislatie.just.ro', 'Portal Legislativ (Ministry of Justice)', DATABASE, UNANSWERED)],
  RS: [publisher('pravno-informacioni-sistem.rs', 'Правно-информациони систем РС (Legal Information System)', DATABASE, answered(200))],
  RU: [publisher('pravo.gov.ru', 'Official Internet Portal of Legal Information', GAZETTE, UNANSWERED)],
  SE: [
    publisher('svenskforfattningssamling.se', 'Svensk författningssamling (SFS)', GAZETTE, answered(403)),
    publisher('riksdagen.se', 'Sveriges riksdag – Svensk författningssamling (database)', DATABASE, answered(200)),
  ],
  SI: [
    publisher('pisrs.si', 'PISRS – Pravno-informacijski sistem RS', DATABASE, answered(200)),
    publisher('uradni-list.si', 'Uradni list Republike Slovenije', GAZETTE, UNANSWERED),
  ],
  SK: [publisher('slov-lex.sk', 'Slov-Lex (Ministry of Justice)', DATABASE, answered(200))],
  SM: [publisher('consigliograndeegenerale.sm', 'Consiglio Grande e Generale – leggi e decreti', DATABASE, answered(200))],
  TR: [
    publisher('mevzuat.gov.tr', 'Mevzuat Bilgi Sistemi', DATABASE, answered(200)),
    publisher('resmigazete.gov.tr', 'T.C. Resmî Gazete', GAZETTE, answered(200)),
  ],
  UA: [publisher('zakon.rada.gov.ua', 'Законодавство України (Verkhovna Rada)', DATABASE, answered(200))],
  UK: [publisher('legislation.gov.uk', 'legislation.gov.uk (The National Archives)', DATABASE, answered(200))],
  XK: [publisher('gzk.rks-gov.net', 'Gazeta Zyrtare e Republikës së Kosovës (Official Gazette)', GAZETTE, answered(200))],
});

/** Hosts only, per jurisdiction. */
export const officialLegalHosts = Object.freeze(Object.fromEntries(Object.entries(officialLegalPublishers).map(([code, list]) => [code, list.map(item => item.host)])));

const UNKNOWN_RIGHTS = Object.freeze({ storage: 'unknown', history: 'unknown', derived_intelligence: 'unknown', redistribution: 'unknown', commercial_use: 'unknown', attribution_required: null });
const NOT_READ = 'Starting point only: not read for rules. A 2027 rule needs an imported official document and a human review (or the PDF gate where it applies).';
const official = { licence: { name: 'UNKNOWN', basis: 'NONE', attribution: 'Cite authority, document and version.' }, rights: UNKNOWN_RIGHTS, role: 'PRIMARY', region: null, categories: [], restriction_classes: [] };

/**
 * Official documents and pages where the 2027 review starts. A seed is never
 * LEGAL_EVIDENCE: it says where to read, not what the law says. `HTML_PDF` seeds
 * are fetched by research; `MANUAL_EVIDENCE` seeds (JavaScript applications whose
 * page shell answers for any path) are read by a person.
 */
export const officialSeedDocuments = Object.freeze([
  {
    ...official,
    source_id: 'seed:de-balm-sunday-holiday-ban',
    jurisdiction: 'DE',
    authority: 'Bundesamt für Logistik und Mobilität (BALM)',
    name: 'Sonn- und Feiertagsfahrverbot in Deutschland (BALM topic page)',
    url: 'https://www.balm.bund.de/DE/Themen/RechtsentwicklungRechtsvorschriften/Rechtsvorschriften/Strassenverkehrsrecht/LKW-Fahrverbote/LKW-Fahrverbote.html',
    url_reachability: answered(200),
    legal_scope: 'Official summary of § 30 StVO and the Ferienreiseverordnung; links the annual BALM list of holidays with a driving ban.',
    geographic_scope: 'Germany (federal)',
    document_version: `Page retrieved ${OFFICIAL_SOURCES_CHECKED_ON}; it links the 2026 holiday list, no 2027 list was linked yet`,
    acquisition: { method: 'HTML_PDF', formats: ['HTML'], access_requirements: [] },
    gates: { technical_documentation: { state: 'MANUAL_ONLY', basis: 'NONE' }, access: { state: 'OPEN', basis: 'VERIFIED_RESPONSE' } },
    update_frequency: 'Annual holiday list; publication date UNKNOWN',
    retrieval_method: 'HTTPS GET, HTML',
    blockers: [NOT_READ, `The 2027 holiday list was not linked on ${OFFICIAL_SOURCES_CHECKED_ON}`],
  },
  {
    ...official,
    source_id: 'seed:cz-esbirka-361-2000-from-2027',
    jurisdiction: 'CZ',
    authority: 'e-Sbírka (Ministerstvo vnitra ČR)',
    name: 'Zákon č. 361/2000 Sb. (zákon o silničním provozu) – budoucí znění účinné od 2027-01-01',
    url: 'https://e-sbirka.gov.cz/sb/2000/361/2027-01-01',
    url_reachability: answered(200),
    legal_scope: 'Official consolidated text of the Road Traffic Act; § 43 holds the weekend, holiday and summer ban.',
    geographic_scope: 'Czechia (national)',
    document_version: 'Future consolidated version (BUDOUCI) effective from 2027-01-01, ELI /eli/cz/sb/2000/361/2027-01-01; the current version is valid 2026-01-01 to 2026-12-31',
    acquisition: { method: 'MANUAL_EVIDENCE', formats: ['HTML (JavaScript application)'], access_requirements: ['JavaScript application: its page shell answers HTTP 200 for any path, so the act and version were confirmed through the public e-Sbírka metadata endpoint'] },
    gates: { technical_documentation: { state: 'MANUAL_ONLY', basis: 'NONE' }, access: { state: 'OPEN', basis: 'VERIFIED_RESPONSE' } },
    update_frequency: 'Consolidated after each amendment',
    retrieval_method: 'HTTPS GET of the public e-Sbírka metadata for /sb/2000/361/2027-01-01 (JSON, HTTP 200)',
    blockers: [NOT_READ, 'UNVERIFIED: whether § 43 changes from 2027-01-01 (amendment 130/2025 Sb. is listed for this version)', 'Official replacement for the private zakonyprolidi.cz copy cited by cz-361; swap at the next human review'],
  },
  {
    ...official,
    source_id: 'seed:cz-esbirka-245-2000',
    jurisdiction: 'CZ',
    authority: 'e-Sbírka (Ministerstvo vnitra ČR)',
    name: 'Zákon č. 245/2000 Sb. o státních svátcích – znění účinné od 2026-05-13',
    url: 'https://e-sbirka.gov.cz/sb/2000/245/2026-05-13',
    url_reachability: answered(200),
    legal_scope: 'Official consolidated text of the Public Holidays Act; the § 43 ban applies on the holidays it lists.',
    geographic_scope: 'Czechia (national)',
    document_version: 'Current consolidated version (AKTUALNI) effective from 2026-05-13 (amendment 59/2026 Sb.), ELI /eli/cz/sb/2000/245/2026-05-13; no later version was listed',
    acquisition: { method: 'MANUAL_EVIDENCE', formats: ['HTML (JavaScript application)'], access_requirements: ['JavaScript application: its page shell answers HTTP 200 for any path, so the act and version were confirmed through the public e-Sbírka metadata endpoint'] },
    gates: { technical_documentation: { state: 'MANUAL_ONLY', basis: 'NONE' }, access: { state: 'OPEN', basis: 'VERIFIED_RESPONSE' } },
    update_frequency: 'Consolidated after each amendment',
    retrieval_method: 'HTTPS GET of the public e-Sbírka metadata for /sb/2000/245 (JSON, HTTP 200)',
    blockers: [NOT_READ, 'Official replacement for the private zakonyprolidi.cz copy cited by cz-245; swap at the next human review'],
  },
]);

/**
 * Supranational portals and other signposts. They point to national publishers;
 * they are never PRIMARY evidence, never a jurisdiction source and never an
 * allowed research host.
 */
export const discoverySignposts = Object.freeze([
  { id: 'n-lex', name: 'N-Lex – common gateway to national law (EU Publications Office)', url: 'https://n-lex.europa.eu/n-lex/', url_reachability: answered(200), scope: 'EU Member States', use: 'DISCOVERY_LEAD', note: 'Finds the national law database; cite the national publication, not N-Lex.' },
  { id: 'e-justice', name: 'European e-Justice Portal – Member State law', url: 'https://e-justice.europa.eu/', url_reachability: answered(403), scope: 'EU Member States', use: 'DISCOVERY_LEAD', note: 'Describes national legal databases; not a legal source for driving bans.' },
  { id: 'itf-oecd', name: 'International Transport Forum (OECD)', url: 'https://www.itf-oecd.org/', url_reachability: answered(403), scope: 'ITF member countries', use: 'DISCOVERY_LEAD', note: 'Studies and statistics; never evidence of a national ban.' },
  { id: 'unece', name: 'UNECE – Inland Transport Committee', url: 'https://unece.org/', url_reachability: answered(403), scope: 'UNECE member States', use: 'DISCOVERY_LEAD', note: 'International agreements and working-party documents; never evidence of a national ban.' },
  { id: 'third-party-compilations', name: 'Private legal compilations, automobile clubs, chambers, associations and ban maps', url: null, url_reachability: null, scope: 'Any jurisdiction', use: 'DISCOVERY_LEAD', note: 'For example zakonyprolidi.cz, cylaw.org, auto clubs or chamber guides: find the official act, then cite the official publisher.' },
  { id: 'ai-overviews', name: 'AI-generated overviews (chatbot answers, screenshots, summaries)', url: null, url_reachability: null, scope: 'Any jurisdiction', use: 'DISCOVERY_LEAD', note: 'Never a source. A claim such as "no general ban" stays UNKNOWN until an official full-period review confirms it.' },
]);
