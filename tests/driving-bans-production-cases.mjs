import {readFileSync} from 'node:fs';
import {dajcEuropeCoverage as coverage} from '../config/europe-coverage.mjs';
import {canonicalDrivingBans as current, drivingBanCalendars} from '../config/driving-ban-calendars/runtime.mjs';
import {snapshot, toIcs, validateCanonical, validWeight, publicationWindow, SCOPE_CHECKS} from '../src/lib/driving-bans/core.mjs';
// Regression cases against the maintained production dataset (2026-09-26 sweep).
const SWEEP = new Date('2026-09-01T08:00:00Z');
// Sources re-retrieved by the 19 Nov 2026 corrections must match that later evidence log instead of the earlier one.
const LATER_LOG = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-11-19-thursday/r6-registry-corrections.json', import.meta.url), 'utf8'));
const LATEST_SHA = new Map(LATER_LOG.retrievals.map(r => [r.source_id, r.sha256]));
// 8 Dec 2026 priority review of January-February 2027 (data/driving-bans/source-reviews/2026-12-08-jan-feb-2027.json).
const R10 = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-12-08-jan-feb-2027.json', import.meta.url), 'utf8'));
const R10_AT = R10.reviewed_at;
const R10_NEW = new Set(R10.new_rules.map(r => r.ban_id));
const R10_REREAD = new Set([...R10_NEW, ...R10.rule_changes.map(r => r.ban_id)]);
// Each full Thursday sweep records a per-jurisdiction check time; only those (and full-scope priority reviews) refresh last_checked.
const FULL_SWEEPS = new Set(current.review_log.filter(r => r.full_registry_sweep).map(r => r.review_id));
const lastSweepCheck = code => current.jurisdiction_reviews[code].review_log.filter(r => FULL_SWEEPS.has(r.review_id)).map(r => r.reviewed_at).sort().at(-1);
// 24 Dec 2026 Thursday sweep: rules added from primary texts (data/driving-bans/source-reviews/2026-12-24-thursday/evidence.json).
const R12 = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-12-24-thursday/evidence.json', import.meta.url), 'utf8'));
const R12_NEW = new Set(R12.new_rules);
const FULL_SCOPE = ['CH', 'CZ', 'HR', 'HU', 'LI', 'LU', 'PL', 'SI', 'SK'];
const ruleEndOf = e => e.valid_to ?? '9999-12-31';
const at = (clock = SWEEP) => snapshot(structuredClone(current), coverage, clock);
const ev = (v, id) => v.events.filter(e => e.ban_id === id);
const one = (v, id, date) => v.events.find(e => e.ban_id === id && e.date === date);
const hours = e => (Date.parse(e.ends_at) - Date.parse(e.starts_at)) / 3600000;
const uids = text => [...text.replace(/\r\n[ \t]/g, '').matchAll(/^UID:(.+)$/gm)].map(m => m[1].trim());
const TZ = {AT:'Europe/Vienna', LI:'Europe/Vaduz', LU:'Europe/Luxembourg', ME:'Europe/Podgorica', BG:'Europe/Sofia', ES:'Europe/Madrid', DE:'Europe/Berlin', FR:'Europe/Paris', IT:'Europe/Rome', CH:'Europe/Zurich', CZ:'Europe/Prague', SK:'Europe/Bratislava', PL:'Europe/Warsaw', HU:'Europe/Budapest', SI:'Europe/Ljubljana', HR:'Europe/Zagreb', PT:'Europe/Lisbon', GR:'Europe/Athens'};

export function registerProductionDrivingBanTests(test, a) {
  test('production: exactly unique central Coverage identities, each with a state for the active window', () => {
    const v = at();
    a.equal(v.jurisdictions.length, coverage.length);
    a.equal(new Set(v.jurisdictions.map(j => j.jurisdiction)).size, coverage.length);
    a.deepEqual(v.jurisdictions.map(j => [j.jurisdiction, j.name]), coverage);
    for (const j of v.jurisdictions) {
      a.deepEqual(j.period, {from: '2026-09-01', to: '2027-09-01'});
      a.ok(['HAS_BAN', 'NO_BAN', 'UNKNOWN'].includes(j.ban_state) && ['PRIMARY_VERIFIED', 'CROSSCHECKED', 'UNVERIFIED', 'SOURCE_UNAVAILABLE'].includes(j.verification_state), j.jurisdiction);
    }
    a.equal(validateCanonical(current, coverage), true);
  });
  test('rolling year exposes verified near-term month portions without pretending future laws are known', () => {
    const v = at(new Date('2026-11-02T12:00:00Z'));
    a.deepEqual(v.window, {from: '2026-11-02', to: '2027-11-02', timezone: 'Europe/Prague'});
    const cz = v.jurisdictions.find(j => j.jurisdiction === 'CZ');
    // Verified on the operational horizon (current + next month); the 12-month outlook is a separate metric.
    a.deepEqual(v.operational_horizon, {from: '2026-11-02', to: '2026-12-31'});
    a.equal(cz.coverage_complete, true, 'the operational horizon is verified');
    a.deepEqual(cz.monthly_coverage.slice(0, 5).map(m => [m.from, m.to, m.coverage_complete]), [
      ['2026-11-02', '2026-11-30', true],
      ['2026-12-01', '2026-12-31', true],
      ['2027-01-01', '2027-01-31', true],
      ['2027-02-01', '2027-02-28', true],
      ['2027-03-01', '2027-03-31', false],
    ]);
    a.equal(cz.outlook.verified_through, '2027-02-28');
    a.ok(cz.outlook.verified_months < cz.outlook.months, 'full 12-month legal coverage has not been verified');
    a.ok(v.events.every(e => e.date <= '2027-02-28'), 'unknown future law must not create extrapolated events');
    a.ok(v.events.every(e => e.date <= e.review_window.to), 'no event outside its own reviewed window');
    a.equal(v.jurisdictions.filter(j => j.ban_state === 'NO_BAN').length, 0);
  });
  test('production: NO_BAN only with complete PRIMARY_VERIFIED evidence; UNVERIFIED/UNKNOWN never NO_BAN', () => {
    for (const j of at().jurisdictions) {
      if (j.ban_state === 'NO_BAN') {
        a.equal(j.verification_state, 'PRIMARY_VERIFIED'); a.equal(j.coverage_complete, true); a.ok(j.no_ban_evidence.length);
        a.ok(SCOPE_CHECKS.every(k => j.scope_checks[k].state === 'PRIMARY_VERIFIED'));
      }
      if (j.verification_state !== 'PRIMARY_VERIFIED') a.notEqual(j.ban_state, 'NO_BAN', j.jurisdiction);
      if (j.coverage_complete) a.ok(SCOPE_CHECKS.every(k => j.scope_checks[k].state === 'PRIMARY_VERIFIED' && j.scope_checks[k].evidence_ids.length), j.jurisdiction);
      if (!j.coverage_complete) a.ok(j.coverage_failures.length, `incomplete ${j.jurisdiction} must state why`);
    }
  });
  test('production: every published event has https source, validity, exceptions, exceptional note and correct timezone', () => {
    const v = at();
    a.ok(v.events.length > 300);
    for (const e of v.events) {
      a.match(e.source_url, /^https:\/\//); a.ok(e.valid_from <= e.date && e.date <= ruleEndOf(e) && e.date <= e.review_window.to, e.uid);
      if (e.valid_to === null) a.ok(e.validity_basis && ['PERMANENT_LAW', 'ANNUAL_REGULATION', 'REGIONAL_RULE'].includes(e.legal_nature), `${e.uid}: open-ended only with a legal basis`);
      a.ok(e.exceptions.length && e.exceptional_relevance && e.legal_basis && e.source_version, e.uid);
      a.equal(e.timezone, TZ[e.jurisdiction], e.uid);
      a.equal(e.verification_state, 'PRIMARY_VERIFIED');
    }
    for (const j of v.jurisdictions.filter(j => j.ban_state === 'HAS_BAN')) a.ok(v.events.some(e => e.jurisdiction === j.jurisdiction), j.jurisdiction);
  });
  test('production: exact weight thresholds are preserved, never rewritten to 7.5t', () => {
    const rule = id => current.rules.find(r => r.ban_id === id);
    a.deepEqual(rule('pl-holidays-2026-11').weight_threshold, {operator: '>', value: 12000, unit: 'kg', applies_to: 'MAM of vehicle or combination'});
    a.equal(rule('bg-holiday-2026-09-22').weight_threshold.value, 12000);
    a.equal(rule('gr-ohi-day-return-2026').weight_threshold.value, 3500);
    a.deepEqual(rule('pt-vci-porto').weight_threshold.all_of.map(w => [w.value, w.unit]), [[3500, 'kg'], [3, 'axles'], [1.1, 'm']]);
    a.ok(rule('ch-sunday').weight_threshold.any_of.some(w => w.operator === 'any'));
    a.ok(rule('li-sunday').weight_threshold.any_of.some(w => w.operator === 'any' && /tractors/.test(w.applies_to)));
    a.deepEqual(rule('li-sunday').weight_threshold.any_of.filter(w => w.value).map(w => w.value), [3500, 5000, 3500]);
    a.ok(current.rules.every(r => validWeight(r.weight_threshold)), 'all weights valid');
  });
  test('weight schema rejects invented or incomplete criteria', () => {
    a.equal(validWeight({operator: '>', unit: 'kg', applies_to: 'x'}), false);
    a.equal(validWeight({operator: 'any', value: 1, applies_to: 'x'}), false);
    a.equal(validWeight({operator: '>', value: 7.5, unit: 't', applies_to: 'x'}), false);
    a.equal(validWeight('>7.5t'), false);
    a.equal(validWeight({any_of: []}), false);
  });
  test('regression Sep 2026 — Austria: 26 October holiday and Tyrol A12 IG-L night ban incl. DST', () => {
    const v = at();
    const h = one(v, 'at-holiday-2026-10-26', '2026-10-26'); a.ok(h); a.equal(h.starts_at, '2026-10-25T23:00:00.000Z'); a.equal(h.ends_at, '2026-10-26T21:00:00.000Z');
    a.equal(hours(one(v, 'at-igl-a12-summer-weekday-2026', '2026-10-24')), 8);
    a.ok(!one(v, 'at-igl-a12-summer-weekday-2026', '2026-10-26'), 'holiday night uses the Sunday/holiday regime');
    a.equal(one(v, 'at-igl-a12-summer-holiday-2026', '2026-10-26').start_time, '23:00');
    a.ok(one(v, 'at-calendar-germany-oct03-2026', '2026-10-03'));
    const nov = at(new Date('2026-10-01T08:00:00Z'));
    a.equal(one(nov, 'at-igl-a12-winter-weekday-2026', '2026-11-02').start_time, '20:00');
  });
  test('regression Sep 2026 — Liechtenstein: 8 September (Maria Geburt) full-day ban', () => {
    const e = one(at(), 'li-holidays-2026', '2026-09-08'); a.ok(e); a.equal(hours(e), 24);
    const li = at().jurisdictions.find(j => j.jurisdiction === 'LI');
    a.equal(li.coverage_complete, true, 'the operational horizon (Sep-Oct 2026) is reviewed');
    a.ok(li.outlook.verified_months < li.outlook.months, '12-month outlook extends beyond legally reviewed dates');
  });
  test('regression Sep 2026 — Luxembourg: direction-specific holiday eves (DE 3 Oct, FR 11 Nov)', () => {
    const v = at(new Date('2026-10-01T08:00:00Z'));
    const fr = one(v, 'lu-france-armistice-2026', '2026-11-10'); a.equal(fr.start_time, '21:30'); a.equal(fr.end_date, '2026-11-11'); a.match(fr.direction, /France/);
    const de = one(at(), 'lu-germany-unity-2026', '2026-10-02'); a.equal(de.start_time, '23:30'); a.match(de.direction, /Germany/);
  });
  test('regression Sep 2026 — Montenegro: R1 ends 15 October, main-road rules end 15 September', () => {
    const v = at();
    a.equal(ev(v, 'me-r1-season-2026').at(-1).date, '2026-10-15');
    a.ok(ev(v, 'me-main-weekend-2026').every(e => e.date <= '2026-09-15'));
  });
  test('regression Sep 2026 — Spain: full Annex II tables, superseded legacy rows, GP Valencia moved to 27-29 Nov', () => {
    const v = at();
    const es = v.events.filter(e => e.jurisdiction === 'ES');
    a.ok(es.filter(e => e.date === '2026-10-30').length >= 16, 'Oct 30 Madrid exit table encoded');
    a.ok(es.some(e => e.date === '2026-09-06' && e.roads[0].startsWith('A-5') && e.end_time === '00:00'));
    a.ok(!es.some(e => e.ban_id.startsWith('es-annex2-oct-2026-')), 'legacy rows superseded');
    const nov = at(new Date('2026-10-01T08:00:00Z')).events.filter(e => e.jurisdiction === 'ES');
    a.ok(nov.some(e => e.date === '2026-11-28' && e.roads[0].startsWith('CV-383')));
    a.ok(!nov.some(e => e.ban_id.startsWith('es-a2-') && ['2026-11-20', '2026-11-21', '2026-11-22'].includes(e.date)), 'no Annex II row on the original GP dates');
    a.equal(current.rules.filter(r => r.ban_id.startsWith('es-annex2-oct-2026-')).every(r => r.status === 'SUPERSEDED'), true);
  });
  test('regression Sep 2026 — Bulgaria: >12t Independence Day 18 Sep outbound and 22 Sep toward Sofia', () => {
    const v = at();
    a.equal(one(v, 'bg-holiday-2026-09-18', '2026-09-18').direction, 'Outbound from Sofia');
    const r = one(v, 'bg-holiday-2026-09-22', '2026-09-22'); a.equal(r.direction, 'Toward Sofia'); a.equal(r.starts_at, '2026-09-22T09:00:00.000Z');
  });
  test('Slovakia 2026: no bans on 1 Sep, 15 Sep, 28 Oct, 17 Nov (not days of rest in 2026)', () => {
    const v = at(new Date('2026-10-01T08:00:00Z'));
    const sk = [...at().events, ...v.events].filter(e => e.jurisdiction === 'SK');
    a.ok(sk.filter(e => e.date < '2027-01-01').every(e => new Date(`${e.date}T12:00:00Z`).getUTCDay() === 0));
    a.deepEqual([...new Set(sk.filter(e => new Date(`${e.date}T12:00:00Z`).getUTCDay() !== 0).map(e => e.date))].sort(), ['2027-01-01', '2027-01-06'], 'only the 2027 days of rest');
  });
  test('weekend, holiday and seasonal regimes expand exactly', () => {
    const v = at();
    a.equal(ev(v, 'de-sunday').filter(e => e.date <= '2026-10-31').length, 8); a.ok(one(v, 'de-holiday-2026-10-03', '2026-10-03'));
    a.deepEqual(one(v, 'de-holiday-2026-10-31', '2026-10-31').regions.length, 9);
    a.deepEqual(ev(v, 'cz-holidays-2026-autumn').map(e => e.date), ['2026-09-28', '2026-10-28', '2026-11-17']);
    const hu = one(v, 'hu-holiday-2026-10-23', '2026-10-22'); a.equal(hu.end_date, '2026-10-23'); a.equal(hours(hu), 24);
    a.equal(one(v, 'it-sundays-september-2026', '2026-09-06').start_time, '07:00'); a.equal(one(v, 'it-sundays-oct-nov-2026', '2026-10-04').start_time, '09:00');
    a.deepEqual(ev(v, 'hr-summer-sunday-2026').map(e => e.date), ['2026-09-06', '2026-09-13']);
    a.ok(one(v, 'si-season-saturday-coast-2026-09-05', '2026-09-05'));
    a.equal(hours(one(v, 'fr-weekend', '2026-10-24')), 25, 'DST weekend has 25 real hours');
    a.ok(!ev(v, 'pt-vci-porto').some(e => e.date === '2026-10-05' || e.date < '2026-09-15'));
    a.deepEqual(ev(v, 'gr-ohi-day-return-2026').map(e => e.date), ['2026-10-28']);
  });
  test('direction and corridor scopes survive into events', () => {
    const v = at();
    a.equal(one(v, 'fr-idf-in-monday', '2026-09-07').direction, 'Province to Paris');
    a.ok(one(v, 'fr-idf-out-friday', '2026-09-04').roads.some(r => r.startsWith('A13')));
    a.match(one(v, 'at-igl-a12-summer-sunday-2026', '2026-09-06').roads[0], /Langkampfen/);
  });
  test('ICS: expired events removed by default, UIDs unique and stable, no NO_BAN/UNKNOWN pseudo-events', () => {
    const v = at();
    const def = uids(toIcs(v)), hist = uids(toIcs(v, {upcoming: false}));
    a.ok(def.every(uid => hist.includes(uid)), 'the whole-window feed must include every upcoming UID');
    a.equal(new Set(hist).size, hist.length); a.deepEqual(hist, uids(toIcs(at(), {upcoming: false})));
    a.equal(uids(toIcs(v, {countries: ['NL']})).length, 0);
  });
  test('web/config/ICS consistency for the production dataset', () => {
    const v = at();
    const projected = new Set();
    for (let d = Date.parse('2026-08-31T00:00:00Z'); d <= Date.parse(v.window.to + 'T00:00:00Z'); d += 7 * 86400000)
      for (const rule of drivingBanCalendars) for (const o of rule.resolve(new Date(d), new Date(d + 6 * 86400000)).occurrences) projected.add(o.uid);
    a.ok(v.events.every(e => projected.has(e.uid)), 'every published event is visible to the config projection');
    a.deepEqual(uids(toIcs(v, {upcoming: false})).sort(), v.events.map(e => e.uid).sort());
    const page = readFileSync(new URL('../src/pages/driving-bans.astro', import.meta.url), 'utf8');
    a.match(page, /Ověření probíhá/); a.match(page, /Bez zákazu/); a.match(page, /officialDrivingBansView\(canonical\)/);
  });
  test('rolling 12-month horizon shifts automatically; unreviewed future months remain fail-closed', () => {
    a.deepEqual(publicationWindow(new Date('2026-09-30T22:30:00Z')), {from: '2026-10-01', to: '2027-10-01', timezone: 'Europe/Prague'});
    const complete = v => v.jurisdictions.filter(j => j.coverage_complete).map(j => j.jurisdiction).sort();
    const oct = at(new Date('2026-10-01T08:00:00Z'));
    a.deepEqual(complete(oct), [...FULL_SCOPE, 'FR', 'IT'].sort(), 'only jurisdictions whose own span covers Oct-Nov');
    const nov = at(new Date('2026-11-01T08:00:00Z'));
    a.deepEqual(complete(nov), [...FULL_SCOPE, 'FR', 'IT'].sort());
    // From December the horizon reaches January 2027; FR and IT await their 2027 instruments.
    const dec = at(new Date('2026-12-01T08:00:00Z'));
    a.deepEqual(complete(dec), FULL_SCOPE);
    for (const j of dec.jurisdictions.filter(row => !FULL_SCOPE.includes(row.jurisdiction))) a.ok(j.ban_state !== 'NO_BAN' && (j.coverage_failures.includes('ACTIVE_WINDOW_NOT_REVERIFIED') || !j.coverage_complete), j.jurisdiction);
    a.ok(!dec.events.some(e => e.date > '2027-02-28'), 'no extrapolation beyond the reviewed span');
    // A missed review fails closed: on 1 Feb 2027 nobody has reviewed March, so nothing stays verified in full.
    const feb = at(new Date('2027-02-01T08:00:00Z'));
    a.deepEqual(complete(feb), []);
    a.ok(feb.jurisdictions.every(j => j.coverage_failures.includes('ACTIVE_WINDOW_NOT_REVERIFIED') && j.ban_state !== 'NO_BAN'));
    a.ok(feb.events.length > 0 && !feb.events.some(e => e.date > '2027-02-28'), 'verified February events stay published; nothing beyond');
  });
  test('1 Oct 2026 rollover: year horizon keeps known bans but no unverified-year NO_BAN', () => {
    const v = at(new Date('2026-10-01T08:30:00Z'));
    a.deepEqual(v.window, {from: '2026-10-01', to: '2027-10-01', timezone: 'Europe/Prague'});
    a.equal(v.jurisdictions.length, coverage.length);
    a.deepEqual(v.operational_horizon, {from: '2026-10-01', to: '2026-11-30'});
    for (const j of v.jurisdictions.filter(row => row.verification_state === 'PRIMARY_VERIFIED')) a.ok(j.coverage_complete && j.reviewed_span.to >= v.operational_horizon.to, j.jurisdiction);
    a.equal(v.jurisdictions.filter(j => j.ban_state === 'NO_BAN').length, 0);
    for (const j of v.jurisdictions) for (const m of j.monthly_coverage) if (m.from > j.reviewed_span.to) a.notEqual(m.status, 'VERIFIED', `${j.jurisdiction} ${m.from}`);
  });
  test('1 Oct 2026 — France: hydrocarbon derogation (NOR TRAT2625304A) is an exception, not a removed ban', () => {
    const v = at(new Date('2026-10-01T08:30:00Z'));
    const we = one(v, 'fr-weekend', '2026-10-03'); a.ok(we, 'weekend ban still published');
    a.ok(we.exceptions.some(x => /TRAT2625304A/.test(x) && /12 October 2026 10:00/.test(x)));
    a.ok(one(v, 'fr-idf-in-monday', '2026-10-05').exceptions.some(x => /TRAT2625304A/.test(x)));
    a.ok(current.sources.some(s => s.source_id === 'fr-arrete-hydrocarbures-20260924' && s.role === 'PRIMARY'));
    const fr = v.jurisdictions.find(j => j.jurisdiction === 'FR');
    a.equal(fr.coverage_complete, true, 'a derogation is an exception, not a coverage gap');
    a.equal(fr.monthly_coverage.find(m => m.from === '2027-01-01').status, 'AWAITING_OFFICIAL_PUBLICATION');
  });
  test('1 Oct 2026 — Germany: federal ban kept, Laender low-water scope keeps DE fail-closed (not fully verified)', () => {
    const v = at(new Date('2026-10-01T08:30:00Z'));
    const de = v.jurisdictions.find(j => j.jurisdiction === 'DE');
    a.equal(de.ban_state, 'HAS_BAN'); a.equal(de.verification_state, 'UNVERIFIED'); a.equal(de.coverage_complete, false);
    a.ok(de.coverage_failures.includes('SAARLAND_LOW_WATER_EXTENSION_STATUS_NOT_PRIMARY_VERIFIED'));
    a.ok(one(v, 'de-sunday', '2026-10-04') && one(v, 'de-holiday-2026-10-03', '2026-10-03'));
    a.ok(one(v, 'de-sunday', '2026-10-04').exceptions.some(x => /North Rhine-Westphalia/.test(x)));
  });
  // 27 Oct 2026 priority review of November-December 2026 (data/driving-bans/source-reviews/2026-10-27-nov-dec.json).
  const NOVDEC = new Date('2026-11-01T08:00:00Z');
  test('27 Oct 2026 — Christmas edge cases follow the exact legal text', () => {
    const v = at(NOVDEC);
    a.ok(one(v, 'ch-holidays-2026-12', '2026-12-25'));
    a.ok(!v.events.some(e => e.jurisdiction === 'CH' && e.date === '2026-12-26' && e.start_time === '00:00'), 'CH: 26 Dec is no ban day when Christmas is a Friday');
    a.deepEqual(ev(v, 'pl-holidays-2026-12').map(e => [e.date, e.start_time, e.end_time]), [['2026-12-25', '08:00', '22:00'], ['2026-12-26', '08:00', '22:00']]);
    a.ok(!v.events.some(e => e.jurisdiction === 'PL' && e.date === '2026-12-24'), 'PL: 24 Dec is a day off but not a ban day, and has no eve ban');
    a.deepEqual(v.events.filter(e => e.jurisdiction === 'SK' && e.date >= '2026-12-24' && e.date <= '2026-12-31').map(e => e.date), ['2026-12-27'], 'SK: the Christmas rest block ends on Sunday');
    a.deepEqual(ev(v, 'hr-holiday-eve-2026-12-24').map(e => [e.start_time, e.end_time]), [['15:00', '23:00']]);
    a.deepEqual(ev(v, 'hr-holiday-last-day-sunday-2026-12-27').map(e => [e.date, e.start_time]), [['2026-12-27', '12:00']]);
    a.deepEqual(ev(v, 'it-sundays-holidays-dec-2026').map(e => e.date), ['2026-12-06', '2026-12-08', '2026-12-13', '2026-12-20', '2026-12-25', '2026-12-26', '2026-12-27']);
    a.deepEqual(ev(v, 'cz-holidays-2026-christmas').map(e => e.date), ['2026-12-24', '2026-12-25', '2026-12-26']);
    a.deepEqual(ev(v, 'lu-germany-christmas-2026').map(e => e.date), ['2026-12-24', '2026-12-25']);
    a.deepEqual(ev(v, 'lu-france-christmas-2026').map(e => e.date), ['2026-12-24']);
  });
  test('19 Nov 2026 — Hungary: 24 Dec is a public holiday (Act LXXII of 2026), continuous ban 23 Dec 22:00 to 27 Dec 22:00', () => {
    const v = at(NOVDEC);
    const hu = v.events.filter(e => e.jurisdiction === 'HU' && e.ends_at > '2026-12-23T00:00:00Z' && e.starts_at < '2026-12-28T00:00:00Z').sort((x, y) => x.starts_at.localeCompare(y.starts_at));
    a.equal(hu[0].starts_at, '2026-12-23T21:00:00.000Z');
    const block = ev(v, 'hu-holiday-2026-12-25-26');
    a.equal(block.length, 1);
    a.equal(block[0].uid, 'hu-holiday-2026-12-25-26-2026-12-24@dajc.eu', 'occurrence identity stays stable across the correction');
    a.equal(block[0].sequence, 1, 'correction increments the revision sequence');
    a.ok(block[0].evidence_ids.includes('hu-act-2026-72'));
    a.equal(hu.at(-1).ends_at, '2026-12-27T21:00:00.000Z');
    for (let i = 1; i < hu.length; i++) a.ok(hu[i].starts_at <= hu[i - 1].ends_at, 'no gap in the holiday block');
  });
  test('27 Oct 2026 — LI, LU and AT standing rules no longer stop at the 31 Oct published window', () => {
    const v = at(NOVDEC);
    for (const [id, date] of [['li-night', '2026-12-15'], ['li-sunday', '2026-11-08'], ['lu-france-weekend', '2026-12-05'], ['lu-germany-weekend', '2026-11-14'], ['at-saturday', '2026-11-07'], ['at-sunday', '2026-12-27'], ['at-night', '2026-12-31']]) a.ok(one(v, id, date), `${id} ${date}`);
    a.ok(one(v, 'li-holidays-2026-12', '2026-12-08') && one(v, 'at-holidays-2026-12', '2026-12-08'));
    const holidayNight = one(v, 'at-igl-a12-winter-holiday-2026-12', '2026-12-08');
    a.equal(holidayNight.start_time, '23:00');
    a.ok(!one(v, 'at-igl-a12-winter-weekday-2026', '2026-12-08'), 'A12 holiday nights start at 23:00, not 20:00');
    a.ok(one(v, 'at-saturday', '2026-12-12').exceptions.some(x => /last two Saturdays before 24 December/.test(x)));
  });
  test('27 Oct 2026 — Germany: 25-26 Dec published, jurisdiction stays fail-closed on low-water exemptions', () => {
    const v = at(NOVDEC);
    a.deepEqual(ev(v, 'de-holiday-2026-12-25-26').map(e => e.date), ['2026-12-25', '2026-12-26']);
    const de = v.jurisdictions.find(j => j.jurisdiction === 'DE');
    a.equal(de.coverage_complete, false);
    a.ok(de.coverage_failures.includes('LOW_WATER_EXEMPTIONS_AFTER_2026_10_31_NOT_PRIMARY_CONFIRMED'));
  });
  test('27 Oct 2026 — unreviewed jurisdictions publish nothing in December and say why', () => {
    const v = at(NOVDEC);
    const reviewed = new Set(['CH', 'CZ', 'FR', 'HR', 'HU', 'IT', 'LI', 'LU', 'PL', 'SI', 'SK', 'AT', 'DE']);
    // 19 Nov 2026: only the three GR B8 rules re-read from ΦΕΚ Β΄ 912/2026 may publish December events for an otherwise unreviewed jurisdiction.
    const grB8 = new Set(['gr-christmas-eve-outbound-2026', 'gr-christmas-return-2026', 'gr-new-year-eve-outbound-2026']);
    // 20 Nov 2026: Spanish December rules re-read row by row (review 2026-11-20.r7-es-dec-cat-bas) carry their own December review window.
    const esDec = new Set(JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-11-20-es-december.json', import.meta.url), 'utf8')).december_rules);
    // 28 Nov 2026: Porto VCI December re-read (review 2026-11-28.r8-new-year-eves-pt).
    const ptDec = new Set(['pt-vci-porto']);
    // 8 Dec 2026: rules re-read for January-February 2027 (review 2026-12-08.r10-jan-feb-2027); 24 Dec 2026: new ES rules (r12).
    a.ok(!v.events.some(e => !reviewed.has(e.jurisdiction) && e.date >= '2026-12-01' && !grB8.has(e.ban_id) && !esDec.has(e.ban_id) && !ptDec.has(e.ban_id) && !R10_REREAD.has(e.ban_id) && !R12_NEW.has(e.ban_id)));
    for (const j of v.jurisdictions.filter(row => !reviewed.has(row.jurisdiction))) a.ok(j.coverage_failures.includes('NOV_DEC_2026_PRIORITY_REVIEW_NOT_PERFORMED'), j.jurisdiction);
    const log = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-10-27-nov-dec.json', import.meta.url), 'utf8'));
    a.equal(log.full_registry_sweep, false);
    a.deepEqual(log.coverage_matrix.map(row => row.jurisdiction), coverage.map(([code]) => code));
    const sources = new Map(current.sources.map(s => [s.source_id, s]));
    for (const r of log.retrievals.filter(row => row.source_id)) a.equal(sources.get(r.source_id)?.content_sha256, LATEST_SHA.get(r.source_id) ?? r.sha256, r.source_id);
  });
  // 19 Nov 2026 Thursday sweep corrections (data/driving-bans/source-reviews/2026-11-19-thursday/).
  test('19 Nov 2026 — France: New Year ban 31 Dec 22:00 to 1 Jan 22:00 and Île-de-France eve restriction', () => {
    const v = at(NOVDEC);
    const ny = ev(v, 'fr-holiday-2027-01-01');
    a.equal(ny.length, 1);
    a.equal(ny[0].starts_at, '2026-12-31T21:00:00.000Z');
    a.equal(ny[0].ends_at, '2027-01-01T21:00:00.000Z', 'carry-out past the reviewed span is kept as the real interval');
    a.deepEqual(ny[0].weight_threshold, {operator: '>', value: 7500, unit: 'kg', applies_to: 'GVW (PTAC) of goods vehicle or combination'});
    a.deepEqual(ev(v, 'fr-idf-out-eve-2026-12-31').map(e => [e.date, e.start_time, e.end_time, e.direction]), [['2026-12-31', '16:00', '22:00', 'Paris to province']]);
    // 2027: only standing rules and the 1-2 Jan IdF rows re-read on 8 Dec 2026; the 2027 complementary arrêté is awaited.
    a.ok(v.events.filter(e => e.jurisdiction === 'FR' && e.date > '2026-12-31').every(e => R10_REREAD.has(e.ban_id) && e.verified_at === R10_AT && e.date <= '2027-02-28'), 'nothing unreviewed after the span is published');
    a.deepEqual(['fr-idf-out-holiday-2027-01-01', 'fr-idf-in-holiday-2027-01-01', 'fr-idf-in-after-holiday-2027-01-02'].map(id => ev(v, id).map(e => [e.date, e.start_time, e.end_time, e.direction])),
      [[['2027-01-01', '22:00', '00:00', 'Paris to province']], [['2027-01-01', '22:00', '00:00', 'Province to Paris']], [['2027-01-02', '06:00', '10:00', 'Province to Paris']]]);
  });
  test('19 Nov 2026 — Greece: B8 December dates only, >3.5 t, A1/A2 direction lists, jurisdiction stays incomplete', () => {
    const v = at(NOVDEC);
    a.deepEqual(['gr-christmas-eve-outbound-2026', 'gr-christmas-return-2026', 'gr-new-year-eve-outbound-2026'].map(id => ev(v, id).map(e => [e.date, e.start_time, e.end_time])),
      [[['2026-12-24', '16:00', '22:00']], [['2026-12-27', '15:00', '22:00']], [['2026-12-31', '15:00', '21:00']]]);
    a.ok(ev(v, 'gr-christmas-return-2026')[0].roads.every(r => /\(to /.test(r)) && /^Return/.test(ev(v, 'gr-christmas-return-2026')[0].direction));
    a.equal(ev(v, 'gr-christmas-eve-outbound-2026')[0].weight_threshold.value, 3500);
    // 8 Dec 2026: B8(δ)-(στ) re-read; January only, February onwards awaits the 2027 KYA.
    a.deepEqual(v.events.filter(e => e.jurisdiction === 'GR' && e.date > '2026-12-31').map(e => [e.date, e.start_time, e.end_time, e.legal_basis]),
      [['2027-01-01', '16:00', '22:00', 'ΦΕΚ Β΄ 912/2026 B8(δ)'], ['2027-01-03', '15:00', '21:00', 'ΦΕΚ Β΄ 912/2026 B8(ε)'], ['2027-01-06', '15:00', '21:00', 'ΦΕΚ Β΄ 912/2026 B8(στ)']]);
    a.ok(ev(v, 'gr-epiphany-return-2027-01-06')[0].roads.every(r => /\(to /.test(r)), 'A2 return roads');
    const gr = v.jurisdictions.find(j => j.jurisdiction === 'GR');
    a.equal(gr.coverage_complete, false);
    a.notEqual(gr.ban_state, 'NO_BAN');
    a.ok(gr.coverage_failures.includes('GR_PERMANENT_2017_DECISION_B3769_NETWORK_NOT_REVIEWED'));
  });
  test('19 Nov 2026 — every re-retrieved source carries the SHA-256 of its evidence log', () => {
    const sources = new Map(current.sources.map(s => [s.source_id, s]));
    a.equal(LATER_LOG.full_registry_sweep, false);
    for (const [id, sha] of LATEST_SHA) a.equal(sources.get(id)?.content_sha256, sha, id);
  });
  test('19 Nov 2026 — targeted corrections do not move the reviewed window or refresh jurisdiction verification', () => {
    // The 8 Dec 2026 review moved the dataset window; each jurisdiction keeps its own reviewed_through.
    a.deepEqual(current.window, {from: '2026-09-01', to: '2027-02-28'});
    a.ok(Object.values(current.jurisdiction_reviews).every(j => j.reviewed_through), 'every jurisdiction states its own reviewed span');
    const last = current.review_log.at(-1);
    a.equal(current.review_log.find(r => r.review_id === '2026-11-19.r6-thursday-hu-fr-gr').full_registry_sweep, false);
    a.deepEqual([...FULL_SWEEPS], ['2026-12-03.thursday-sweep', '2026-12-10.r11-thursday-sweep', '2026-12-24.r12-thursday-sweep']);
    a.equal(last.review_id, '2026-12-24.r12-thursday-sweep');
    a.deepEqual(last.full_scope_jurisdictions, [], 'the 24 Dec sweep fully re-verified no jurisdiction');
    a.deepEqual(last.individual_rule_jurisdictions, ['AT', 'ES', 'FR']);
    a.equal(current.jurisdiction_reviews.HU.last_verified, R10_AT, 'full-scope Jan-Feb 2027 review');
    a.equal(current.jurisdiction_reviews.FR.last_verified, '2026-10-27T11:20:00.000Z', 'individual-rule reviews never refresh verification');
    a.equal(current.jurisdiction_reviews.GR.last_verified, null);
  });
  // 2 Nov 2026 targeted review of ES and DE (data/driving-bans/source-reviews/2026-11-02-es-de.json).
  test('2 Nov 2026 — Spain: Annex VII, Catalonia and Basque Country November rows; ES stays fail-closed', () => {
    const v = at(NOVDEC);
    const basque = ev(v, 'es-bas-a2-2026-11-11-cross-border');
    a.equal(basque.length, 1);
    a.equal(basque[0].starts_at, '2026-11-10T21:00:00.000Z');
    a.equal(basque[0].ends_at, '2026-11-11T21:00:00.000Z');
    a.ok(/cross-border transport only/.test(basque[0].vehicle_scope));
    const nov = (id) => ev(v, id).filter(e => e.date < '2026-12-01');
    a.deepEqual(nov('es-cat-n-ii-630-682-saturdays').map(e => e.date), ['2026-11-07', '2026-11-14', '2026-11-21', '2026-11-28']);
    a.deepEqual(nov('es-cat-n-ii-630-682-sundays').map(e => [e.date, e.start_time, e.end_time]), ['01', '08', '15', '22', '29'].map(d => [`2026-11-${d}`, '17:00', '22:00']));
    a.deepEqual(nov('es-cat-pyrenees-winter-saturdays-2026-11-12').map(e => e.date), ['2026-11-28']);
    a.equal(nov('es-a7-n-340-957-997-mma-7500').length, 30);
    a.deepEqual(one(v, 'es-a7-n-232-446-330-axles-4', '2026-11-15').weight_threshold, {operator: '>=', value: 4, unit: 'axles', applies_to: 'number of axles of the goods vehicle / combination'});
    a.equal(one(v, 'es-cat-gt26t-n-ii-n-240-n-340-permanent', '2026-11-15').weight_threshold.value, 26000);
    const es = v.jurisdictions.find(j => j.jurisdiction === 'ES');
    a.equal(es.coverage_complete, false);
    a.equal(es.scope_checks.corridors.state, 'UNVERIFIED');
    const de = v.jurisdictions.find(j => j.jurisdiction === 'DE');
    a.equal(de.coverage_complete, false);
    a.ok(de.coverage_failures.includes('LOW_WATER_EXEMPTIONS_AFTER_2026_10_31_NOT_PRIMARY_CONFIRMED'));
    const log = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-11-02-es-de.json', import.meta.url), 'utf8'));
    a.equal(log.full_registry_sweep, false);
    const sources = new Map(current.sources.map(s => [s.source_id, s]));
    for (const r of log.retrievals.filter(row => row.source_id)) a.equal(sources.get(r.source_id)?.content_sha256, LATEST_SHA.get(r.source_id) ?? r.sha256, r.source_id);
  });
  // 20 Nov 2026 targeted December review of ES (data/driving-bans/source-reviews/2026-11-20-es-december.json).
  test('20 Nov 2026 — Spain December: DGT Annex II, Catalonia (Annex A, Aran) and Basque rows; ES stays fail-closed and not "fresh"', () => {
    const v = at(new Date('2026-11-20T12:00:00Z'));
    const esDecRules = new Set(JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-11-20-es-december.json', import.meta.url), 'utf8')).december_rules);
    const dgt = v.events.filter(e => e.ban_id.startsWith('es-a2-2026-12-'));
    a.equal(dgt.length, 72, 'every December Annex II row-date of BOE-A-2026-1255 is published once');
    a.ok(dgt.every(e => e.date >= '2026-12-01' && e.date <= '2026-12-31'));
    const a1 = one(v, 'es-a2-2026-12-a-1-11-8-50-16002200-salida-madrid', '2026-12-04');
    a.equal(a1.starts_at, '2026-12-04T15:00:00.000Z'); a.equal(a1.ends_at, '2026-12-04T21:00:00.000Z'); a.equal(a1.direction, 'Salida Madrid');
    a.deepEqual(a1.weight_threshold, {operator: '>', value: 7500, unit: 'kg', applies_to: 'maximum authorised mass of goods vehicle / combination'});
    const n230Fri = ev(v, 'es-a2-2026-12-n-230-64-1-116-1-17002400-frontera-francia-fridays');
    a.deepEqual(n230Fri.map(e => e.date), ['2026-12-04', '2026-12-11', '2026-12-18']);
    a.ok(n230Fri[0].exceptions.some(x => /habitual residence/.test(x)), 'generic Friday table exception');
    const n230Xmas = ev(v, 'es-a2-2026-12-n-230-64-1-116-1-17002400-frontera-francia-24-31-dec');
    a.deepEqual(n230Xmas.map(e => e.date), ['2026-12-24', '2026-12-31']);
    a.ok(!n230Xmas[0].exceptions.some(x => /habitual residence/.test(x)), 'no residence exception is printed for 24/31 Dec');
    a.ok(ev(v, 'es-cat-aran-2026-12-france-fridays')[0].exceptions.some(x => /7\.2 b\)/.test(x)));
    for (const id of ['es-cat-aran-2026-12-france-24-31-dec', 'es-cat-aran-2026-12-lleida']) a.ok(!ev(v, id)[0].exceptions.some(x => /7\.2 b\)/.test(x)), id);
    a.ok(ev(v, 'es-cat-aran-2026-12-lleida')[0].exceptions.some(x => /at least half of the vehicle's load capacity/.test(x)), '7.2 c) half-load condition');
    a.ok(v.events.filter(e => e.jurisdiction === 'ES' && e.date >= '2026-12-01' && e.date <= '2026-12-31').every(e => esDecRules.has(e.ban_id) || R12_NEW.has(e.ban_id)), 'only the explicitly reviewed rules publish December events');
    for (const id of esDecRules) {
      const rule = current.rules.find(r => r.ban_id === id);
      a.ok(rule && rule.review_window.to >= '2026-12-31' && ['2026-11-20T12:30:00.000Z', R10_AT].includes(rule.verified_at), `${id} carries its own December re-read`);
      a.ok(v.events.some(e => e.ban_id === id && e.date >= '2026-12-01'), `${id} is listed only if it publishes December events`);
    }
    a.deepEqual(ev(v, 'es-a2-2026-12-a-4-323-230-09002200-sentido-madrid').map(e => [e.date, e.start_time, e.end_time]), [['2026-12-08', '09:00', '22:00']]);
    a.deepEqual(['es-cat-aran-2026-12-france-fridays', 'es-cat-aran-2026-12-france-24-31-dec'].flatMap(id => ev(v, id)).map(e => [e.date, e.start_time, hours(e)]), ['04', '11', '18', '24', '31'].map(d => [`2026-12-${d}`, '17:00', 7]), '17:00-24:00');
    a.deepEqual(ev(v, 'es-cat-aran-2026-12-lleida').map(e => e.date), ['2026-12-06', '2026-12-08', '2026-12-13', '2026-12-20', '2026-12-27']);
    a.ok(ev(v, 'es-cat-pyrenees-winter-sundays-holidays-2026-12').some(e => e.date === '2026-12-26'), 'Sant Esteve is a 2026 Catalan holiday outside Aran');
    a.deepEqual(['es-cat-inmaculada-2026-12-a2-lleida-t', 'es-cat-inmaculada-2026-12-a2-barcelona-t'].map(id => ev(v, id).map(e => [e.date, e.direction])),
      [[['2026-12-04', 'Hacia Lleida (L)']], [['2026-12-08', 'Hacia Barcelona (B)']]]);
    a.deepEqual(ev(v, 'es-bas-a2-2026-12-06-08-bilbao').map(e => [e.date, e.start_time, e.end_time, e.direction]), [['2026-12-06', '16:00', '21:00', 'Bilbao'], ['2026-12-08', '16:00', '21:00', 'Bilbao']]);
    a.deepEqual(ev(v, 'es-cat-pyrenees-winter-saturdays-2026-11-12').map(e => e.date), ['2026-11-28', '2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
    // January 2027: only rows re-read on 8 Dec 2026 under the prorogation; Basque and Catalan dated rows stay UNKNOWN.
    const esJan = v.events.filter(e => e.jurisdiction === 'ES' && e.date > '2026-12-31');
    a.ok(esJan.length && esJan.every(e => (R10_REREAD.has(e.ban_id) || R12_NEW.has(e.ban_id)) && e.date <= '2027-01-31'), 'only re-read January rows');
    a.ok(!esJan.some(e => /^es-(bas|cat-aran|cat-pyrenees|cat-inmaculada)/.test(e.ban_id)), 'dated regional January rows are not published');
    const es = v.jurisdictions.find(j => j.jurisdiction === 'ES');
    a.equal(es.coverage_complete, false); a.notEqual(es.ban_state, 'NO_BAN'); a.equal(es.verification_state, 'UNVERIFIED');
    a.ok(!es.coverage_failures.includes('ES_DECEMBER_2026_ANNEX_II_AND_REGIONAL_ROWS_NOT_ENCODED'));
    for (const gap of ['ES_ANNEX_V_EXCEPTIONAL_ADR_RESTRICTIONS_NOT_EVENT_ENCODED', 'ES_BASQUE_ADR_AND_SPECIAL_TRANSPORT_RESTRICTIONS_NOT_ENCODED', 'ES_CATALONIA_EUROMODULAR_SPECIAL_AND_ADR_RESTRICTIONS_NOT_ENCODED']) a.ok(es.coverage_failures.includes(gap), gap);
    a.equal(one(v, 'es-a7-n-340-957-997-mma-7500', '2026-12-15').verified_at, R10_AT, 'Annex VII re-read on 8 Dec 2026 (prorogation)');
    a.equal(current.jurisdiction_reviews.ES.last_checked, lastSweepCheck('ES'), 'only a full Thursday sweep, never a targeted review, refreshes the full-sweep age');
    a.notEqual(current.jurisdiction_reviews.ES.last_checked, R10_AT, 'the 8 Dec individual-rule review did not refresh ES');
    a.equal(current.jurisdiction_reviews.ES.reviewed_through, '2026-12-31');
    const log = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-11-20-es-december.json', import.meta.url), 'utf8'));
    a.equal(log.full_registry_sweep, false);
    const sources = new Map(current.sources.map(s => [s.source_id, s]));
    for (const id of ['es-boe-2026-11-20', 'es-cat-isp-300-2026-11-20', 'cat-labour-holidays-2026', 'es-bas-2026-11-20', 'es-cat-isp-1933-2026']) a.equal(sources.get(id)?.content_sha256, log.retrievals.find(r => r.source_id === id).sha256, id);
    for (const r of log.retrievals.filter(row => row.same_as_19_nov)) a.equal(sources.get(r.source_id)?.content_sha256, r.sha256, `${r.source_id}: PR #144 evidence re-read byte-identical`);
  });
  // 28 Nov 2026 audit: New Year eve bans that start on 31 Dec inside the reviewed span (data/driving-bans/source-reviews/2026-11-28-new-year-eves-pt.json).
  test('28 Nov 2026 — New Year eve bans starting 31 Dec (HU, HR, LU) and Porto VCI December holidays', () => {
    const v = at(new Date('2026-11-28T12:00:00Z'));
    const hu = ev(v, 'hu-holiday-2027-01-01');
    a.deepEqual(hu.map(e => [e.starts_at, e.ends_at]), [['2026-12-31T21:00:00.000Z', '2027-01-01T21:00:00.000Z']]);
    a.deepEqual(ev(v, 'hr-holiday-eve-2026-12-31').map(e => [e.starts_at, e.ends_at]), [['2026-12-31T14:00:00.000Z', '2026-12-31T22:00:00.000Z']]);
    a.deepEqual(ev(v, 'lu-france-new-year-2027').map(e => [e.starts_at, e.ends_at, e.direction]), [['2026-12-31T20:30:00.000Z', '2027-01-01T20:45:00.000Z', 'Transit toward France']]);
    a.deepEqual(ev(v, 'lu-germany-new-year-2027').map(e => [e.starts_at, e.ends_at, e.direction]), [['2026-12-31T22:30:00.000Z', '2027-01-01T20:45:00.000Z', 'Transit toward Germany']]);
    const vci = ev(v, 'pt-vci-porto').map(e => e.date).filter(d => d >= '2026-12-01');
    a.ok(vci.length > 0, 'Porto VCI publishes December working days');
    for (const holiday of ['2026-12-01', '2026-12-08', '2026-12-25']) a.ok(!vci.includes(holiday), holiday);
    a.ok(!vci.some(d => [0, 6].includes(new Date(d + 'T12:00:00Z').getUTCDay())), 'working days only');
    a.ok(!v.events.some(e => e.date > '2027-02-28'), 'nothing is published after the reviewed span');
    a.ok(!vci.includes('2027-01-01'), 'New Year 2027 is a holiday');
    for (const j of ['HU', 'HR', 'LU', 'PT']) a.notEqual(v.jurisdictions.find(x => x.jurisdiction === j)?.ban_state, 'NO_BAN');
    a.ok(current.jurisdiction_reviews.HU.last_checked >= R10_AT, 'full-scope review of Jan-Feb 2027 or a later full sweep');
    a.equal(current.jurisdiction_reviews.HU.last_checked, [lastSweepCheck('HU'), R10_AT].sort().at(-1));
    a.equal(current.jurisdiction_reviews.PT.last_checked, lastSweepCheck('PT'), 'targeted reviews never refresh the full-sweep date');
    const log = JSON.parse(readFileSync(new URL('../data/driving-bans/source-reviews/2026-11-28-new-year-eves-pt.json', import.meta.url), 'utf8'));
    const sources = new Map(current.sources.map(s => [s.source_id, s]));
    for (const r of log.retrievals) a.equal(sources.get(r.source_id)?.content_sha256, r.sha256, r.source_id);
  });
  // 8 Dec 2026 priority review: January-February 2027 (data/driving-bans/source-reviews/2026-12-08-jan-feb-2027.json).
  test('8 Dec 2026 — every rule has a legal nature; standing law never ends artificially on 31 December', () => {
    const hydrated = current.rules;
    a.ok(hydrated.every(r => ['PERMANENT_LAW', 'ANNUAL_REGULATION', 'REGIONAL_RULE', 'TEMPORARY_RESTRICTION'].includes(r.legal_nature)), 'legal_nature on every production rule');
    for (const r of hydrated.filter(r => r.status === 'ACTIVE' && ['weekly', 'daily'].includes(r.schedule.kind) && ['PERMANENT_LAW', 'REGIONAL_RULE'].includes(r.legal_nature)))
      a.notEqual(r.valid_to, '2026-12-31', `${r.ban_id}: standing rule with an artificial year-end`);
    for (const r of hydrated.filter(r => r.valid_to === null)) {
      a.notEqual(r.legal_nature, 'TEMPORARY_RESTRICTION', r.ban_id);
      a.ok(r.validity_basis && r.review_window.to <= current.window.to, `${r.ban_id}: open-ended, but published only for its review window`);
    }
    a.ok(hydrated.filter(r => r.legal_nature === 'TEMPORARY_RESTRICTION').every(r => r.valid_to), 'temporary restrictions always end');
  });
  test('8 Dec 2026 — January-February 2027 holiday bans follow the exact legal text', () => {
    const v = at(new Date('2026-12-28T09:00:00Z'));
    const window = (id, date) => { const e = one(v, id, date); a.ok(e, `${id} ${date}`); return [e.starts_at, e.ends_at]; };
    a.deepEqual(window('cz-holidays-2027-01', '2027-01-01'), ['2027-01-01T12:00:00.000Z', '2027-01-01T21:00:00.000Z']);
    a.deepEqual(ev(v, 'sk-holidays-2027-01').map(e => e.date), ['2027-01-01', '2027-01-06']);
    a.deepEqual(ev(v, 'pl-holidays-2027-01').map(e => [e.date, e.start_time, e.end_time]), [['2027-01-01', '08:00', '22:00']]);
    a.ok(!v.events.some(e => e.jurisdiction === 'PL' && ['2026-12-31', '2027-01-06'].includes(e.date)), 'PL: no eve ban, 6 Jan not listed');
    a.deepEqual(ev(v, 'si-holidays-2027-01-02').map(e => e.date), ['2027-01-01', '2027-01-02', '2027-02-08']);
    a.deepEqual(['hr-holiday-last-day-sunday-2027-01-03', 'hr-holiday-eve-2027-01-05', 'hr-holiday-last-day-2027-01-06'].map(id => ev(v, id).map(e => [e.date, e.start_time, e.end_time])),
      [[['2027-01-03', '12:00', '23:00']], [['2027-01-05', '15:00', '23:00']], [['2027-01-06', '14:00', '23:00']]]);
    a.deepEqual(window('de-holiday-2027-01-01', '2027-01-01'), ['2026-12-31T23:00:00.000Z', '2027-01-01T21:00:00.000Z']);
    a.ok(!v.events.some(e => e.jurisdiction === 'DE' && e.date === '2027-01-06'), 'DE: 6 Jan is not a §30(4) day');
    a.deepEqual(ev(v, 'at-holidays-2027-01').map(e => e.date), ['2027-01-01', '2027-01-06']);
    a.deepEqual(ev(v, 'ch-holidays-2027-01').map(e => [e.date, (Date.parse(e.ends_at) - Date.parse(e.starts_at)) / 3600000]), [['2027-01-01', 24]]);
    a.ok(!v.events.some(e => e.jurisdiction === 'CH' && e.date === '2027-01-02' && e.ban_id.startsWith('ch-holidays')), 'CH: Berchtoldstag is not a federal ban day');
    a.deepEqual(ev(v, 'li-holidays-2027-01').map(e => e.date), ['2027-01-01', '2027-01-06']);
    a.ok(!v.events.some(e => e.jurisdiction === 'LI' && e.date === '2027-02-02' && e.ban_id.startsWith('li-holidays')), 'LI: 2 Feb is not in Art. 89');
    // Weight thresholds and vehicle scope come from the profile, never rewritten.
    a.equal(one(v, 'pl-holidays-2027-01', '2027-01-01').weight_threshold.value, 12000);
    a.equal(one(v, 'gr-new-year-day-outbound-2027', '2027-01-01').weight_threshold.value, 3500);
  });
  test('8 Dec 2026 — Tyrol A12 winter nights: 1 and 6 Jan 2027 start at 23:00, never at the working-day 20:00', () => {
    const v = at(new Date('2026-12-28T09:00:00Z'));
    for (const date of ['2027-01-01', '2027-01-06']) {
      a.ok(!one(v, 'at-igl-a12-winter-weekday-2026', date), `${date}: no 20:00 working-day start`);
      a.equal(one(v, 'at-igl-a12-winter-holiday-2027-01', date).start_time, '23:00');
    }
    a.equal(one(v, 'at-igl-a12-winter-weekday-2026', '2027-01-02').start_time, '20:00', 'Saturday is a working day');
    a.ok(current.rules.find(r => r.ban_id === 'at-igl-a12-winter-weekday-2026').schedule.excluded_dates.includes('2027-03-29'), 'Easter Monday 2027 excluded ahead of its review');
  });
  test('8 Dec 2026 — Spain January 2027: prorogued generic rows only; dated regional rows stay UNKNOWN', () => {
    const v = at(new Date('2026-12-28T09:00:00Z'));
    a.deepEqual(ev(v, 'es-a2-2027-01-n-230-64-1-116-1-17002400-frontera-francia-fridays').map(e => e.date), ['2027-01-01', '2027-01-08', '2027-01-15', '2027-01-22', '2027-01-29']);
    a.ok(one(v, 'es-a2-2027-01-n-230-64-1-116-1-17002400-frontera-francia-fridays', '2027-01-08').exceptions.some(x => /habitual residence/.test(x)));
    a.deepEqual(ev(v, 'es-a2-2027-01-n-230-149-2-133-6-13002000-benabarre').map(e => [e.date, e.start_time, e.end_time]), ['03', '10', '17', '24', '31'].map(d => [`2027-01-${d}`, '13:00', '20:00']));
    a.ok(one(v, 'es-a7-n-340-957-997-mma-7500', '2027-01-31') && !one(v, 'es-a7-n-340-957-997-mma-7500', '2027-02-01'), 'Annex VII published through 31 Jan only');
    a.ok(!v.events.some(e => e.jurisdiction === 'ES' && e.date > '2027-01-31'), 'February awaits the 2027 DGT resolution');
    const es = v.jurisdictions.find(j => j.jurisdiction === 'ES');
    a.notEqual(es.ban_state, 'NO_BAN');
    for (const code of ['ES_PV_JANUARY_2027_DATED_ROWS_UNKNOWN_PROROGATION_EXCLUDES_CONCRETE_DATES', 'ES_CAT_PYRENEES_ARAN_JANUARY_2027_ANALOGOUS_APPLICATION_NOT_DETERMINABLE']) a.ok(es.coverage_failures.includes(code), code);
    a.equal(es.monthly_coverage.find(m => m.from === '2027-01-01').status, 'AWAITING_OFFICIAL_PUBLICATION');
    a.ok(R10.unknown_not_encoded.some(u => u.region === 'País Vasco') && R10.unknown_not_encoded.some(u => u.region === 'Catalunya'));
  });
  test('8 Dec 2026 — awaited 2027 instruments: IT, FR, BG, ES, AT spring calendars and GR February are never VERIFIED or NO_BAN', () => {
    const v = at(new Date('2026-12-28T09:00:00Z'));
    const month = (code, from) => v.jurisdictions.find(j => j.jurisdiction === code).monthly_coverage.find(m => m.from === from);
    for (const [code, from] of [['IT', '2027-01-01'], ['FR', '2027-01-01'], ['BG', '2027-01-01'], ['ES', '2027-02-01'], ['AT', '2027-03-01'], ['GR', '2027-02-01']]) {
      a.equal(month(code, from).status, 'AWAITING_OFFICIAL_PUBLICATION', `${code} ${from}`);
      a.equal(month(code, from).coverage_complete, false);
    }
    a.ok(!v.events.some(e => e.jurisdiction === 'IT' && e.date > '2026-12-31'), 'no inferred Italian 2027 calendar');
    a.ok(!v.events.some(e => e.jurisdiction === 'BG' && e.date > '2026-12-31'));
    a.equal(v.jurisdictions.filter(j => j.ban_state === 'NO_BAN').length, 0);
  });
  test('8 Dec 2026 — every new source carries the SHA-256 of its 8 Dec retrieval', () => {
    const byUrl = new Map(R10.retrievals.map(r => [r.url, r]));
    const sources = current.sources.filter(src => R10.new_sources.includes(src.source_id));
    a.equal(sources.length, R10.new_sources.length);
    for (const src of sources) { a.equal(src.role, 'PRIMARY'); a.equal(src.content_sha256, byUrl.get(src.url)?.sha256, src.source_id); }
    a.ok(R10.retrievals.every(r => r.http_status === 200));
  });
  // 24 Dec 2026 Thursday sweep (r12).
  test('24 Dec 2026 — AT Lueg 2027 (BGBl. II 385/2026): both directions, January-February Saturdays 07-15; AT stays incomplete', () => {
    const v = at(new Date('2026-12-24T09:00:00Z'));
    const sats = ['2027-01-09', '2027-01-16', '2027-01-23', '2027-01-30', '2027-02-06', '2027-02-13', '2027-02-20', '2027-02-27'];
    for (const id of ['at-lueg-south-saturdays-2027', 'at-lueg-north-saturdays-2027']) {
      a.deepEqual(ev(v, id).map(e => [e.date, e.start_time, e.end_time]), sats.map(d => [d, '07:00', '15:00']), id);
      a.equal(ev(v, id)[0].starts_at, '2027-01-09T06:00:00.000Z');
      a.equal(ev(v, id)[0].weight_threshold.value, 7500);
    }
    a.ok(/Italian state border/.test(ev(v, 'at-lueg-south-saturdays-2027')[0].direction) && /toward Innsbruck/.test(ev(v, 'at-lueg-north-saturdays-2027')[0].direction));
    a.ok(ev(v, 'at-lueg-north-saturdays-2027')[0].roads.every(r => !/A12|A14/.test(r)), 'northbound applies on the A13 only');
    const at_ = v.jurisdictions.find(j => j.jurisdiction === 'AT');
    a.equal(at_.coverage_complete, false); a.equal(at_.monthly_coverage.find(m => m.from === '2027-01-01').status, 'PARTIAL');
  });
  test('24 Dec 2026 — ES Navarra transit ban and Valladolid A-11 detour: exact thresholds, open legal end, bounded publication', () => {
    const v = at(new Date('2026-12-24T09:00:00Z'));
    const na = ev(v, 'es-na-n-121-a-belate-transit-4-axles'), va = ev(v, 'es-dgt-vp-3001-va-101-gt7500');
    a.deepEqual([na[0].date, na[0].start_time, na[0].end_time, na.at(-1).date], ['2026-12-24', '06:00', '22:00', '2027-01-31']);
    a.deepEqual(na[0].weight_threshold.all_of.map(x => [x.operator, x.value, x.unit]), [['>=', 4, 'axles'], ['>', 7500, 'kg']]);
    a.ok(/transit only/.test(na[0].vehicle_scope) && na[0].exceptions.some(x => /Baztan/.test(x)));
    a.ok(!at(new Date('2026-12-01T09:00:00Z')).events.some(e => e.ban_id === 'es-na-n-121-a-belate-transit-4-axles' && e.date < '2026-12-18'), 'not before it took effect');
    a.equal(hours(va[0]), 24); a.equal(va[0].roads.length, 2);
    for (const id of R12_NEW) a.equal(current.rules.find(r => r.ban_id === id).verified_at, R12.reviewed_at, id);
  });
  test('24 Dec 2026 — FR poultry exceptions raise the sequence without changing any ban time; signed Italian decree is not published early', () => {
    const v = at(new Date('2026-12-24T09:00:00Z'));
    for (const [id, seq] of [['fr-weekend', 3], ['fr-holiday-2026-12-25', 2], ['fr-holiday-2027-01-01', 1]]) {
      const r = current.rules.find(x => x.ban_id === id);
      a.equal(r.sequence, seq, id); a.ok(r.exceptions.some(x => /TRAT2634221A/.test(x)), id);
    }
    a.ok(current.rules.filter(r => /^fr-idf/.test(r.ban_id)).every(r => !r.exceptions.some(x => /TRAT2634221A/.test(x))), 'Art. 4 exceptions do not apply to Île-de-France');
    a.ok(!v.events.some(e => e.jurisdiction === 'IT' && e.date > '2026-12-31'), 'DM 282/2026 enters into force only on publication in the GU');
    for (const r of R12.registry_sources) a.equal(current.sources.find(s => s.source_id === r.source_id)?.content_sha256, r.sha256, r.source_id);
  });
  // Date simulations around the year change: the public calendar never goes dark and never over-claims.
  for (const [label, clock, horizonTo, complete] of [
    ['28 Dec 2026', '2026-12-28T09:00:00Z', '2027-01-31', FULL_SCOPE],
    ['31 Dec 2026', '2026-12-31T09:00:00Z', '2027-01-31', FULL_SCOPE],
    ['1 Jan 2027', '2027-01-01T09:00:00Z', '2027-02-28', FULL_SCOPE],
    ['2 Jan 2027', '2027-01-02T09:00:00Z', '2027-02-28', FULL_SCOPE],
    ['1 Feb 2027 (no further review)', '2027-02-01T09:00:00Z', '2027-03-31', []],
  ]) test(`simulation ${label}: events continue, verification follows each own reviewed span`, () => {
    const v = at(new Date(clock));
    a.equal(v.operational_horizon.to, horizonTo);
    a.deepEqual(v.jurisdictions.filter(j => j.coverage_complete).map(j => j.jurisdiction).sort(), complete);
    a.ok(v.upcoming_events.length > 100, 'no outage after 31 December');
    a.ok(!v.events.some(e => e.date > '2027-02-28'), 'nothing beyond the reviewed span');
    a.equal(v.jurisdictions.filter(j => j.ban_state === 'NO_BAN').length, 0);
    for (const j of v.jurisdictions) if (!j.coverage_complete) a.ok(j.coverage_failures.length, j.jurisdiction);
    const ics = toIcs(v, {countries: ['CZ']});
    a.ok(ics.includes(`X-DAJC-COVERAGE-HORIZON:${v.operational_horizon.from}/${horizonTo}`));
    a.ok(uids(ics).every(uid => v.upcoming_events.some(e => e.uid === uid)));
    a.ok(v.upcoming_events.some(e => e.jurisdiction === 'CZ' && e.date >= v.window.from), 'CZ Sundays continue');
  });

}
