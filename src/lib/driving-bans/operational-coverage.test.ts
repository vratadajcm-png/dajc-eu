import { describe, expect, it } from 'vitest';
import { canonicalDrivingBans, getDrivingBansSnapshot } from '../../../config/driving-ban-calendars/runtime.mjs';
import { dajcEuropeCoverage, corridorOnlyJurisdictions } from '../../../config/europe-coverage.mjs';
import { operationalWatchPlan } from '../../../config/driving-ban-sources/operational-watch.mjs';
import {
  OPERATIONAL_CATEGORIES, OPERATIONAL_VERIFICATION_STATES, HUB_BATCH_LIMIT,
  buildOperationalCoverage, buildOperationalWatchPlan, classifyFindingVerification,
  sourcesAreIndependent, batchRecords, hubOperationalReport, operationalCheckWindow,
} from './operational-coverage.mjs';
import { validateRestrictionGeometry, extractSourcedGeometry, mapFeatureFromRule } from './restriction-geometry.mjs';
import { runTwoHourMonitor } from './two-hour-monitor.mjs';
import { detectProtocol } from './operational-adapters.mjs';

const now = new Date('2026-12-23T10:00:00Z');

describe('operational coverage matrix', () => {
  it('tracks exactly the 50 approved jurisdictions and keeps KZ/RU/TR corridor-only', () => {
    const view = getDrivingBansSnapshot(now);
    const coverage = buildOperationalCoverage({ canonical: canonicalDrivingBans, view, identities: dajcEuropeCoverage, watchPlan: operationalWatchPlan, now });
    expect(coverage.tracked).toBe(50);
    expect(coverage.jurisdictions.map(row => row.jurisdiction)).toEqual(dajcEuropeCoverage.map(([code]) => code));
    expect(coverage.coverage_authority).toBe('config/europe-coverage.mjs');
    for (const code of corridorOnlyJurisdictions) {
      const row = coverage.jurisdictions.find(item => item.jurisdiction === code);
      expect(row?.corridor_only).toBe(true);
      expect(row?.partial_reasons).toContain('CORRIDOR_SCOPE_MOTORWAY_MAIN_ROAD_ONLY');
    }
    expect(operationalWatchPlan.missing_watch_targets).toEqual([]);
    expect(operationalWatchPlan.jurisdictions.every(row => row.targets.length > 0)).toBe(true);
  });

  it('covers every required category and never reports COMPLETE without evidence', () => {
    const view = getDrivingBansSnapshot(now);
    const coverage = buildOperationalCoverage({ canonical: canonicalDrivingBans, view, identities: dajcEuropeCoverage, watchPlan: operationalWatchPlan, now });
    expect(OPERATIONAL_CATEGORIES).toHaveLength(11);
    for (const row of coverage.jurisdictions) {
      expect(Object.keys(row.categories)).toEqual([...OPERATIONAL_CATEGORIES]);
      for (const cell of Object.values(row.categories) as Array<{ state: string }>) {
        expect(OPERATIONAL_VERIFICATION_STATES).toContain(cell.state);
      }
    }
    expect(coverage.complete).toBe(false);
    expect(coverage.state).not.toBe('COMPLETE');
    expect(coverage.jurisdictions.find(row => row.jurisdiction === 'NL')?.categories.LEZ_ZEZ_EMISSIONS.state).toBe('UNVERIFIED');
    expect(coverage.jurisdictions.find(row => row.jurisdiction === 'RO')?.legal_verification_state).toBe('SOURCE_UNAVAILABLE');
  });

  it('checks the current and the next calendar month, including a weekend clock', () => {
    const saturday = operationalCheckWindow(new Date('2026-12-26T10:00:00Z'));
    expect(saturday.current_month.month).toBe('2026-12');
    expect(saturday.next_month.month).toBe('2027-01');
    expect(saturday.timezone).toBe('Europe/Prague');
  });

  it('refuses a parallel geographic register', () => {
    expect(() => buildOperationalWatchPlan({ canonical: canonicalDrivingBans, identities: [['XX', 'Nowhere']] as any })).toThrow(/50 approved/);
  });
});

describe('verification independence and fail-closed absence', () => {
  it('does not treat two reprints of the same notice as independent', () => {
    expect(sourcesAreIndependent(
      { url: 'https://example-a.test/notice', title: 'Bridge closed', published_at: '2026-12-23' },
      { url: 'https://www.example-a.test/copy', title: 'Bridge closed', published_at: '2026-12-23' },
    )).toBe(false);
    expect(sourcesAreIndependent(
      { url: 'https://gov.example/a', title: 'Notice A' },
      { url: 'https://police.example/b', title: 'Notice B' },
    )).toBe(true);
  });

  it('keeps a single secondary report UNVERIFIED and an unavailable source from becoming NO_BAN', () => {
    expect(classifyFindingVerification({ secondaries: [{ ok: true, url: 'https://press.example/a' }] })).toBe('UNVERIFIED');
    expect(classifyFindingVerification({
      secondaries: [
        { ok: true, url: 'https://press.example/a', title: 'A' },
        { ok: true, url: 'https://club.example/b', title: 'B' },
      ],
    })).toBe('SECONDARY_VERIFIED');
    expect(classifyFindingVerification({ unavailable: true })).toBe('SOURCE_UNAVAILABLE');
    expect(classifyFindingVerification({ unavailable: true, explicitNoBan: true })).toBe('SOURCE_UNAVAILABLE');
    expect(classifyFindingVerification({ primary: { ok: true, role: 'PRIMARY' }, explicitNoBan: true })).toBe('NO_BAN_CONFIRMED');
    expect(classifyFindingVerification({ conflict: true, primary: { ok: true, role: 'PRIMARY' } })).toBe('CONFLICT');
  });
});

describe('geometry contract', () => {
  it('never invents coordinates and rejects unsourced points', () => {
    expect(validateRestrictionGeometry(null).coordinates).toBeNull();
    expect(() => validateRestrictionGeometry({ kind: 'POINT', coordinates: [14.4, 50.1], accuracy: 'EXACT' })).toThrow(/geometry_source/);
    expect(() => validateRestrictionGeometry({ kind: 'POINT', coordinates: [14.4, 50.1], accuracy: 'EXACT', geometry_source: 'https://ndic.cz/x', invented: true })).toThrow(/Invented/);
    const sourced = validateRestrictionGeometry({
      kind: 'POINT', coordinates: [14.4, 50.1], accuracy: 'EXACT', geometry_source: 'https://ndic.cz/x', road_number: 'D1',
    });
    expect(sourced.coordinates).toEqual([14.4, 50.1]);
  });

  it('extracts DATEX coordinates only when the payload contains them', () => {
    const empty = extractSourcedGeometry('<situation><comment>roadworks</comment></situation>', { sourceUrl: 'https://datex.example/feed', jurisdiction: 'CZ' });
    expect(empty.coordinates).toBeNull();
    const located = extractSourcedGeometry('<latitude>50.08</latitude><longitude>14.43</longitude><roadNumber>D1</roadNumber>', { sourceUrl: 'https://datex.example/feed', jurisdiction: 'CZ' });
    expect(located.kind).toBe('POINT');
    expect(located.geometry_source).toBe('https://datex.example/feed');
    expect(located.road_number).toBe('D1');
  });

  it('publishes map features with roads and direction even when geometry is absent', () => {
    const feature = mapFeatureFromRule({
      ban_id: 'cz-demo', jurisdiction: 'CZ', roads: ['D1'], regions: [], direction: 'Brno',
      source_url: 'https://e-sbirka.gov.cz/', verification_state: 'PRIMARY_VERIFIED',
    });
    expect(feature.geometry_available).toBe(false);
    expect(feature.geometry.coordinates).toBeNull();
    expect(feature.road_number).toBe('D1');
    expect(feature.direction).toBe('Brno');
  });
});

describe('two-hour monitor and Hub batches', () => {
  it('records unavailable sources without confirming an open road and deduplicates findings', async () => {
    const plan = {
      targets: [
        { source_id: 'cz-a', jurisdiction: 'CZ', url: 'https://www.gov.cz/', role: 'PRIMARY', protocol: 'HTML_PDF', origin: 'TEST', categories: ['WEEKEND_HOLIDAY_SEASONAL'] },
        { source_id: 'cz-b', jurisdiction: 'CZ', url: 'https://www.gov.cz/feed', role: 'PRIMARY', protocol: 'RSS_ATOM', origin: 'TEST', categories: ['REGIONAL_TEMPORARY'] },
      ],
    };
    const rss = `<?xml version="1.0"?><rss version="2.0"><channel><item><guid>same</guid><title>Closure</title><link>https://www.gov.cz/1</link></item></channel></rss>`;
    const report = await runTwoHourMonitor({
      plan: { targets: [...plan.targets, ...dajcEuropeCoverage.filter(([code]) => code !== 'CZ').map(([code]) => ({
        source_id: `${code}-fallback`, jurisdiction: code, url: `https://${code.toLowerCase()}.example.invalid/`, role: 'PRIMARY', protocol: 'HTML_PDF', origin: 'TEST', categories: ['WEEKEND_HOLIDAY_SEASONAL'],
      }))] },
      now,
      fetcher: async (url) => {
        if (url.includes('gov.cz/feed')) return { ok: true, bytes: Buffer.from(rss), content_type: 'application/rss+xml', sha256: 'a'.repeat(64), retrieved_at: now.toISOString() };
        if (url.includes('gov.cz')) return { ok: false, availability: 'SOURCE_UNAVAILABLE', code: 'HTTP_STATUS', http_status: 503 };
        return { ok: false, availability: 'SOURCE_UNAVAILABLE', code: 'HTTP_STATUS', http_status: 404 };
      },
    });
    expect(report.tracked).toBe(50);
    expect(report.legal_review_performed).toBe(false);
    expect(report.registry_written).toBe(false);
    const cz = report.jurisdictions.find(row => row.jurisdiction === 'CZ');
    expect(cz?.reachable_primary).toBe(1);
    expect(cz?.unavailable_sources.some(source => source.source_id === 'cz-a')).toBe(true);
    expect(report.findings).toHaveLength(1);
    const again = await runTwoHourMonitor({
      plan: { targets: plan.targets },
      previous: { results: report.results, findings: report.findings },
      now,
      fetcher: async (url) => url.includes('feed')
        ? { ok: true, bytes: Buffer.from(rss), content_type: 'application/rss+xml', sha256: 'a'.repeat(64), retrieved_at: now.toISOString() }
        : { ok: false, availability: 'SOURCE_UNAVAILABLE', code: 'HTTP_STATUS', http_status: 503 },
    });
    expect(again.findings).toHaveLength(0);
  });

  it('splits Hub records into batches of 35 and drops duplicate keys', () => {
    const records = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, dedupe_key: `k${i % 38}` }));
    const batched = batchRecords(records);
    expect(batched.limit).toBe(HUB_BATCH_LIMIT);
    expect(batched.total).toBe(38);
    expect(batched.batches[0]).toHaveLength(35);
    expect(batched.batches[1]).toHaveLength(3);
    expect(batched.dropped_duplicates).toBe(2);
  });

  it('reports Hub sections separately and keeps operational COMPLETE false', () => {
    const view = getDrivingBansSnapshot(now);
    const coverage = buildOperationalCoverage({ canonical: canonicalDrivingBans, view, identities: dajcEuropeCoverage, watchPlan: operationalWatchPlan, now });
    const hub = hubOperationalReport(coverage, null);
    expect(hub.geographic_coverage.tracked).toBe(50);
    expect(hub.geographic_coverage.corridor_only).toEqual(['KZ', 'RU', 'TR']);
    expect(Object.keys(hub.category_coverage)).toEqual([...OPERATIONAL_CATEGORIES]);
    expect(hub.partial_reasons.limit).toBe(35);
    expect(hub.complete).toBe(false);
    expect(hub.operational_state).not.toBe('COMPLETE');
  });

  it('detects DATEX and RSS payloads', () => {
    expect(detectProtocol('application/xml', '<d2LogicalModel><situationPublication/></d2LogicalModel>')).toBe('DATEX_II');
    expect(detectProtocol('application/rss+xml', '<rss version="2.0"></rss>')).toBe('RSS_ATOM');
  });
});
