import { coverageName, isTrackedJurisdiction } from '../../config/europe-coverage.mjs';
// Best-effort fetch + classification of one configured source into zero or
// more candidate findings. Sources can be read from a known RSS/Atom feed
// OR directly from an official HTML page. This matters because many European
// road authorities do not expose a usable feed.
//
// Every source remains isolated: one unreachable or malformed source never
// aborts the whole monitor run. HTML fallback only accepts links on the same
// official host (including www/subdomain variants), and the same conservative
// operational-relevance filter used for RSS items is applied before a link
// becomes a finding.

import Parser from 'rss-parser';
import { extractPdfSourceText, MAX_PDF_SOURCE_BYTES } from './pdf-source-text.mjs';
import { FINDING_TYPES } from './findings.mjs';
import { checkOperationalRelevance } from './relevance-filter.mjs';
import { checkIngestionRoadContext } from './transport-domain.mjs';
import { extractPublicationDate, extractValidityPeriod } from './publication-date.mjs';
import { looksBinary } from './text-quality.mjs';

const FETCH_TIMEOUT_MS = 12_000;
const FETCH_RETRIES = 2;
const MAX_ITEMS_PER_SOURCE = 15;
const MAX_HTML_FINDINGS_PER_SOURCE = 20;
const MAX_HTML_DETAILS_PER_SOURCE = 12;
const MAX_HTML_ANCHORS_SCANNED = 300;
const MAX_SUMMARY_CHARS = 1_800;
const DETAIL_CONCURRENCY = 4;


const CLASSIFICATION_RULES = [
  { type: 'driving_ban', pattern: /driving ban|weekend ban|holiday ban|seasonal ban|fahrverbot|lkw-fahrverbot|interdiction de circuler|restriction de circulation|zakaz jazd|zákaz jízd|restricții de circulație|restricciones de circulación/i },
  { type: 'police_escort', pattern: /police escort|polizeieskorte|doprovod policie/i },
  { type: 'escort_requirement', pattern: /escort vehicle|pilot vehicle|begleitfahrzeug|ausnahmetransportbegleit|transportbegleit|BF[- ]?escort|véhicule pilote|accompagnement.{0,40}convoi exceptionnel|accompagnateur.{0,40}convoi exceptionnel|vehículo piloto|acompañamiento.{0,40}transporte especial/i },
  { type: 'border_restriction', pattern: /border crossing|border restriction|grenzübergang|hraniční přechod|frontier crossing|poste frontière/i },
  // Word boundaries matter: a bare "pont" also matched "Pontificio" and
  // "ponts et chaussées" (an authority name), mislabelling unrelated pages.
  { type: 'bridge_restriction', pattern: /\bbridge\b|brücke|brucke|\bviaduct\b|\bmost\b|\bponts?\b|\bponte\b/i },
  { type: 'tunnel_restriction', pattern: /\btunnel\b|\btunel\b|galleria/i },
  { type: 'road_closure', pattern: /road closure|closed to traffic|full closure|vollsperrung|sperrung|uzavírka|uzavierka|gesperrt|fermeture|chiusura|cierre|închidere/i },
  { type: 'roadworks', pattern: /roadworks|road works|construction works|stavební práce|baustelle|bauarbeiten|travaux|lavori|obras|lucrări/i },
  { type: 'permit_system', pattern: /permit system|digital permit|online permit|nový systém povolení|VEMAGS/i },
  { type: 'permit_change', pattern: /\bpermit\b|povolení|genehmigung|vergunning|autorisation|autorizzazione|permiso|autorizație/i },
  { type: 'route_restriction', pattern: /diversion|detour|alternative route|objížďka|umleitung|déviation|deviazione|desvío|deviere/i },
  { type: 'operational_change', pattern: /procedure change|new requirement|new rule|nové pravidlo|neue regel|nouvelle règle|nuova regola/i },
  { type: 'equipment', pattern: /equipment requirement|vehicle requirement|povinná výbava/i },
  { type: 'market', pattern: /market report|fleet growth|industry outlook/i },
];

export function classify(text) {
  for (const rule of CLASSIFICATION_RULES) {
    if (rule.pattern.test(text)) return rule.type;
  }
  return null;
}

const GENERAL_TRANSPORT_CONTEXT =
  /oversize|abnormal load|heavy transport|wide load|special transport|convoi exceptionnel|ausnahmetransport|ausnahmefahr|großraum|schwertransport|trasporto eccezionale|transporte especial|agabaritic|\bHGV\b|\blorry\b|\btruck\b|\bfreight\b|\bcargo\b|heavy vehicle|weight limit|height limit|axle load|\btoll\b|motorway|highway|autobahn|autoroute|autostrada|autopista|reconstruction|construction works/i;

function isRelevant(text, matchedType, source) {
  if (!checkOperationalRelevance(text).ok) return false;
  if (!checkIngestionRoadContext({ title: text, sourceName: source?.name || '' }).ok) return false;
  if (matchedType) return true;
  return GENERAL_TRANSPORT_CONTEXT.test(text);
}

const ROUTE_CODE_PATTERN = /\b([A-Z]\d{1,3})\b/;

export function guessLocation(text, fallback) {
  const match = text.match(ROUTE_CODE_PATTERN);
  return match ? match[1] : fallback;
}

function decodeHtmlEntities(value) {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));
}

function stripHtml(value = '') {
  return decodeHtmlEntities(
    value
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractDetailText(html, maxChars = MAX_SUMMARY_CHARS) {
  const cleaned = html
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<header\b[^>]*>[\s\S]*?<\/header>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ');

  const scopes = [];
  for (const tag of ['article', 'main']) {
    const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
    let match;
    while ((match = re.exec(cleaned))) {
      const text = stripHtml(match[1]);
      if (text.length >= 120) scopes.push(text);
    }
  }

  const text = scopes.sort((a, b) => b.length - a.length)[0] || stripHtml(cleaned);
  return text.slice(0, maxChars);
}

export function extractDetailHeading(html) {
  const match = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
  const title = stripHtml(match?.[1] || '');
  return title.length >= 8 && title.length <= 280 ? title : null;
}

function normalizedHost(hostname) {
  return hostname.toLowerCase().replace(/^www\./, '');
}

function sameOfficialHost(candidateUrl, sourceUrl) {
  try {
    const a = normalizedHost(new URL(candidateUrl).hostname);
    const b = normalizedHost(new URL(sourceUrl).hostname);
    return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
  } catch {
    return false;
  }
}

function resolveLink(href, baseUrl) {
  if (!href || /^(?:mailto:|tel:|javascript:|#)/i.test(href)) return null;
  try {
    const url = new URL(href, baseUrl);
    if (!/^https?:$/.test(url.protocol)) return null;
    url.hash = '';
    return url.toString();
  } catch {
    return null;
  }
}

function enclosingHtmlContext(html, start, end) {
  // Prefer a semantic/list container so one neighbouring link cannot make an
  // unrelated anchor look transport-relevant. This specifically prevents
  // navigation items such as "Careers" from inheriting words like "closure"
  // from the next anchor in the page.
  for (const tag of ['article', 'li', 'tr', 'p', 'section', 'div']) {
    const openRe = new RegExp(`<${tag}\\b[^>]*>`, 'gi');
    let openMatch;
    let openIndex = -1;
    while ((openMatch = openRe.exec(html)) && openMatch.index < start) {
      openIndex = openMatch.index;
    }
    if (openIndex < 0) continue;

    const closeBefore = html.lastIndexOf(`</${tag}>`, start);
    if (closeBefore > openIndex) continue;

    const closeIndex = html.indexOf(`</${tag}>`, end);
    if (closeIndex < 0) continue;

    const sliceEnd = closeIndex + tag.length + 3;
    if (sliceEnd - openIndex > 3_000) continue;
    return stripHtml(html.slice(openIndex, sliceEnd));
  }

  // No useful enclosing block: fall back to the anchor text only. Do not
  // use an arbitrary surrounding byte window because sibling links can
  // contaminate classification.
  return stripHtml(html.slice(start, end));
}

function countryNameFor(source) {
  return coverageName(source.country);
}

function toFinding({ source, title, summary, sourceUrl, publication = null }) {
  const text = `${title} ${summary || ''}`;
  const type = classify(text) || 'infrastructure';
  // Effective dates only when the text states them explicitly.
  const validity = extractValidityPeriod(text, { country: countryNameFor(source), referenceDate: publication?.date });
  return {
    country: countryNameFor(source),
    jurisdiction: source.country,
    region: source.region || null,
    location: guessLocation(text, source.authority),
    type,
    title,
    summary: summary ? summary.slice(0, MAX_SUMMARY_CHARS) : null,
    validFrom: validity?.validFrom ?? null,
    validTo: validity?.validTo ?? null,
    impact: null,
    recommendedAction: null,
    // Date the official source published the item (not when DAJC found it);
    // null when the source offers no verifiable date. See publication-date.mjs.
    publishedAt: publication?.date ?? null,
    publishedAtSource: publication?.source ?? null,
    sourceName: source.name,
    sourceUrl,
    confidence: 'unverified',
  };
}

/**
 * Extract operationally relevant links from an official HTML listing/home page.
 * Exported for deterministic unit tests; network fetching stays in
 * fetchSourceFindings().
 */
export function extractHtmlFindings(html, source, pageUrl = source.url) {
  const findings = [];
  const seen = new Set();
  const anchorRe = /<a\b[^>]*href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi;

  let match;
  let scanned = 0;
  while ((match = anchorRe.exec(html)) && scanned < MAX_HTML_ANCHORS_SCANNED) {
    scanned += 1;
    const href = match[1] || match[2] || match[3] || '';
    const sourceUrl = resolveLink(href, pageUrl);
    if (!sourceUrl || !sameOfficialHost(sourceUrl, source.url) || seen.has(sourceUrl)) continue;

    const title = stripHtml(match[4] || '');
    if (title.length < 8 || title.length > 280) continue;

    const context = enclosingHtmlContext(html, match.index, anchorRe.lastIndex);
    const text = `${title} ${context}`;

    // HTML is less structured than RSS, so use a stricter ingestion rule:
    // require a specific operational restriction/change classification.
    // Generic "infrastructure" fallback remains available for structured
    // feeds, but not for arbitrary website navigation/content links.
    const matchedType = classify(text);
    if (!matchedType || !checkOperationalRelevance(text).ok) continue;
    if (!checkIngestionRoadContext({ title, summary: context, sourceName: source.name }).ok) continue;

    // Avoid generic account/navigation anchors inheriting a restriction word
    // from a larger container. Operational titles normally carry either a
    // classification term or a route code; known generic UI labels do not.
    const genericUiTitle =
      /^(?:read more|more|details|learn more|login|log in|sign in|register|registration|account|edit registration|anmeldung|anmeldung bearbeiten|mehr erfahren|weiterlesen|zobrazit více|více|detaily)$/i;
    if (genericUiTitle.test(title)) continue;

    seen.add(sourceUrl);
    findings.push(toFinding({
      source,
      title,
      summary: context === title ? null : context,
      sourceUrl,
      // Only the URL is known until the detail page is fetched.
      publication: extractPublicationDate({ url: sourceUrl, country: countryNameFor(source) }),
    }));

    if (findings.length >= MAX_HTML_FINDINGS_PER_SOURCE) break;
  }

  return findings;
}

function discoverFeedLinks(html, pageUrl) {
  const urls = [];
  const linkRe = /<link\b[^>]*>/gi;
  for (const tag of html.match(linkRe) || []) {
    if (!/rel\s*=\s*["'][^"']*alternate/i.test(tag)) continue;
    if (!/type\s*=\s*["'](?:application\/(?:rss\+xml|atom\+xml)|text\/xml)/i.test(tag)) continue;
    const href = tag.match(/href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    const resolved = resolveLink(href?.[1] || href?.[2] || href?.[3] || '', pageUrl);
    if (resolved) urls.push(resolved);
  }
  return [...new Set(urls)];
}

async function fetchWithTimeout(url, timeoutMs, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; DajcOversizeMonitor/2.0; +https://dajc.eu)',
        Accept: accept,
      },
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

// Reads at most `limit` bytes of a response body; a larger body is rejected without buffering the rest.
export async function readBounded(res, limit, timeoutMs = FETCH_TIMEOUT_MS) {
  const declared = Number(res.headers.get('content-length') || 0);
  if (declared > limit) throw new Error('PDF source rejected: exceeds safe size');
  if (!res.body?.getReader) {
    const whole = Buffer.from(await res.arrayBuffer());
    if (whole.byteLength > limit) throw new Error('PDF source rejected: exceeds safe size');
    return whole;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    let timer;
    const stalled = new Promise((_, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('timeout'), { name: 'AbortError' })), Math.max(0, deadline - Date.now())); });
    let chunk;
    try { chunk = await Promise.race([reader.read(), stalled]); }
    catch (err) { await reader.cancel().catch(() => {}); throw err; }
    finally { clearTimeout(timer); }
    const { done, value } = chunk;
    if (done) break;
    total += value.byteLength;
    if (total > limit) { await reader.cancel().catch(() => {}); throw new Error('PDF source rejected: exceeds safe size'); }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

export async function fetchTextWithRetry(url, accept) {
  let lastError;
  for (let attempt = 1; attempt <= FETCH_RETRIES; attempt += 1) {
    try {
      const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS, accept);
      if (res.ok) {
        const finalUrl = res.url || url;
        const mime = res.headers.get('content-type') || '';
        if (/application\/pdf/i.test(mime) || /\.pdf(?:$|[?#])/i.test(finalUrl)) {
          // A rejected PDF (signature, size, unreadable text) is deterministic: fail closed without retrying.
          let pdfText;
          try { pdfText = extractPdfSourceText(await readBounded(res, MAX_PDF_SOURCE_BYTES)); }
          catch (err) { if (/^PDF source (?:rejected|unreadable)/.test(err?.message || '')) return { ok: false, error: err.message }; throw err; }
          return { ok: true, text: pdfText, finalUrl, contentType: 'text/plain; extracted-from=application/pdf' };
        }
        return { ok: true, text: await res.text(), finalUrl };
      }
      lastError = `HTTP ${res.status}`;
      if (res.status < 500 && res.status !== 429) break;
    } catch (err) {
      lastError = err?.name === 'AbortError' ? 'timeout' : (err?.message || String(err));
    }
  }
  return { ok: false, error: lastError || 'unreachable' };
}

async function parseFeed(raw, source, feedUrl, parser) {
  const feed = await parser.parseString(raw);
  const items = (feed.items || []).slice(0, MAX_ITEMS_PER_SOURCE);
  return items
    .filter((item) => {
      const text = `${item.title || ''} ${item.contentSnippet || item.summary || ''}`;
      return isRelevant(text, classify(text), source);
    })
    .map((item) => {
      const sourceUrl = item.link || feedUrl || source.url;
      return toFinding({
        source,
        title: item.title || '(untitled)',
        summary: item.contentSnippet || item.summary || null,
        sourceUrl,
        publication: extractPublicationDate({
          feedDate: item.isoDate || item.pubDate || null,
          url: sourceUrl,
          country: countryNameFor(source),
        }),
      });
    });
}

async function enrichDetailFindings(findings, source, listingUrl) {
  const enriched = [...findings];
  const limit = Math.min(MAX_HTML_DETAILS_PER_SOURCE, enriched.length);
  let nextIndex = 0;

  async function worker() {
    while (true) {
      const index = nextIndex;
      nextIndex += 1;
      if (index >= limit) return;

      const finding = enriched[index];
      if (!finding?.sourceUrl || finding.sourceUrl === listingUrl) continue;

      const fetched = await fetchTextWithRetry(
        finding.sourceUrl,
        'text/html, application/xhtml+xml, */*'
      );
      if (!fetched.ok) continue;
      // A PDF or other binary document is not readable text here: keep the
      // listing-level title/summary (and the URL date) instead of bytes.
      if (looksBinary(fetched.text)) continue;

      const detailText = extractDetailText(fetched.text);
      if (detailText.length < 120 || !checkOperationalRelevance(detailText).ok) continue;

      const detailHeading = extractDetailHeading(fetched.text);
      const title = detailHeading && classify(`${detailHeading} ${detailText}`)
        ? detailHeading
        : finding.title;
      const combined = `${title} ${detailText}`;
      const publication = extractPublicationDate({
        feedDate: finding.publishedAtSource === 'feed' ? finding.publishedAt : null,
        html: fetched.text,
        text: detailText,
        url: finding.sourceUrl,
        country: finding.country,
      });
      const validity = extractValidityPeriod(combined, { country: finding.country, referenceDate: publication?.date });

      enriched[index] = {
        ...finding,
        title,
        summary: detailText,
        type: classify(combined) || finding.type,
        location: guessLocation(combined, finding.location || source.authority),
        publishedAt: publication?.date ?? finding.publishedAt ?? null,
        publishedAtSource: publication?.source ?? finding.publishedAtSource ?? null,
        validFrom: validity ? validity.validFrom : finding.validFrom ?? null,
        validTo: validity ? validity.validTo : finding.validTo ?? null,
      };
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(DETAIL_CONCURRENCY, limit) }, () => worker())
  );
  return enriched;
}

function dedupeFindingsByUrl(findings) {
  const byUrl = new Map();
  for (const finding of findings) {
    if (!finding?.sourceUrl) continue;
    const previous = byUrl.get(finding.sourceUrl);
    // Prefer the richer detail-page version when the same URL was discovered
    // through both RSS and official HTML.
    if (!previous || (finding.summary || '').length > (previous.summary || '').length) {
      byUrl.set(finding.sourceUrl, finding);
    }
  }
  return [...byUrl.values()];
}

function htmlCandidates(source) {
  const configured = Array.isArray(source.htmlUrls) ? source.htmlUrls : [];
  return [...new Set([...configured, source.url].filter(Boolean))];
}

/**
 * @returns {Promise<{
 *   source: string,
 *   status: 'ok'|'unavailable',
 *   findings: object[],
 *   method?: 'feed'|'html',
 *   sourceUrlUsed?: string,
 *   error?: string
 * }>}
 */
export async function fetchSourceFindings(source, { now = new Date().toISOString() } = {}) {
  if (!isTrackedJurisdiction(source.country) || source.jurisdictionId) throw new Error('Out-of-scope monitoring source');
  void now;
  const parser = new Parser({ timeout: FETCH_TIMEOUT_MS });
  const collected = [];
  const methods = new Set();
  const endpoints = [];
  let readableFeed = null;
  let anyOfficialHtmlReachable = false;
  let lastError = null;

  // Feed is one discovery channel, not a substitute for checking the
  // authority's web news/traffic pages. We intentionally continue into the
  // HTML scan even when RSS returned useful findings.
  if (source.feedUrl) {
    const fetched = await fetchTextWithRetry(
      source.feedUrl,
      'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'
    );
    if (fetched.ok) {
      try {
        const findings = await parseFeed(fetched.text, source, fetched.finalUrl, parser);
        readableFeed = fetched.finalUrl;
        methods.add('feed');
        endpoints.push(fetched.finalUrl);
        if (findings.length > 0) {
          collected.push(...await enrichDetailFindings(findings, source, fetched.finalUrl));
        }
      } catch (err) {
        lastError = `feed parse failed: ${err?.message || err}`;
      }
    } else {
      lastError = fetched.error;
    }
  }

  // Always inspect official HTML as an independent discovery channel.
  for (const pageUrl of htmlCandidates(source)) {
    const fetched = await fetchTextWithRetry(
      pageUrl,
      'text/html, application/xhtml+xml, application/rss+xml, application/atom+xml, */*'
    );
    if (!fetched.ok) {
      lastError = fetched.error;
      continue;
    }

    anyOfficialHtmlReachable = true;
    methods.add('html');
    endpoints.push(fetched.finalUrl);

    const htmlFindings = extractHtmlFindings(fetched.text, source, fetched.finalUrl);
    if (htmlFindings.length > 0) {
      collected.push(...await enrichDetailFindings(htmlFindings, source, fetched.finalUrl));
    }

    // Also inspect any feed advertised by the HTML page, even when another
    // configured feed already worked. Official sites often expose different
    // streams for press releases vs traffic notices.
    for (const discoveredFeed of discoverFeedLinks(fetched.text, fetched.finalUrl)) {
      if (discoveredFeed === readableFeed || discoveredFeed === source.feedUrl) continue;
      const feedFetch = await fetchTextWithRetry(
        discoveredFeed,
        'application/rss+xml, application/atom+xml, application/xml, text/xml, */*'
      );
      if (!feedFetch.ok) continue;
      try {
        const findings = await parseFeed(feedFetch.text, source, feedFetch.finalUrl, parser);
        readableFeed = feedFetch.finalUrl;
        methods.add('feed');
        endpoints.push(feedFetch.finalUrl);
        if (findings.length > 0) {
          collected.push(...await enrichDetailFindings(findings, source, feedFetch.finalUrl));
        }
      } catch {
        // Keep the successful HTML result; one malformed advertised feed must
        // never hide the web-news channel.
      }
    }
  }

  const findings = dedupeFindingsByUrl(collected);
  if (methods.size > 0 || anyOfficialHtmlReachable || readableFeed) {
    const method = methods.has('feed') && methods.has('html')
      ? 'hybrid'
      : methods.has('feed') ? 'feed' : 'html';
    return {
      source: source.id,
      status: 'ok',
      method,
      sourceUrlUsed: [...new Set(endpoints)][0] || source.url,
      findings,
    };
  }

  return {
    source: source.id,
    status: 'unavailable',
    findings: [],
    error: lastError || 'no official source endpoint reachable',
  };
}

export { FINDING_TYPES };
