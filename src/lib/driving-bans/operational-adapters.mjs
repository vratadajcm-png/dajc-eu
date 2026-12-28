/**
 * Structured adapters for the two-hour Driving Bans watch.
 * DATEX II, NAP, RSS/Atom, JSON/XML and HTML/PDF are classified here.
 * Adapter output is an observation, never a legal driving-ban rule and never
 * NO_BAN. Geometry is copied only when the payload itself contains coordinates.
 */
import Parser from 'rss-parser';
import { extractSourcedGeometry, emptyGeometry } from './restriction-geometry.mjs';

const rss = new Parser({ timeout: 15000 });

export const ADAPTER_PROTOCOLS = Object.freeze(['DATEX_II', 'RSS_ATOM', 'JSON_API', 'XML_API', 'HTML_PDF']);

export function detectProtocol(contentType = '', body = '', declared = '') {
  const type = String(contentType || '').toLowerCase();
  const text = String(body || '').slice(0, 4000);
  if (declared && ADAPTER_PROTOCOLS.includes(declared) && declared !== 'HTML_PDF') return declared;
  if (/datex|d2logicalmodel|situationpublication/i.test(text)) return 'DATEX_II';
  if (/rss|atom/.test(type) || /<rss[\s>]|<feed[\s>]/i.test(text)) return 'RSS_ATOM';
  if (/json/.test(type) || /^\s*[{[]/.test(text)) return 'JSON_API';
  if (/xml/.test(type) || /^\s*</.test(text) && /<\/?[a-z]/i.test(text) && !/<html/i.test(text)) return 'XML_API';
  return 'HTML_PDF';
}

export async function adaptRetrievedDocument({ bytes, contentType, source, retrievedAt }) {
  const text = Buffer.isBuffer(bytes) ? bytes.toString('utf8') : String(bytes || '');
  const protocol = detectProtocol(contentType, text, source.protocol);
  const geometry = extractSourcedGeometry(text, { sourceUrl: source.url, jurisdiction: source.jurisdiction });
  if (protocol === 'RSS_ATOM') return { protocol, ...(await adaptRss(text, source, retrievedAt)), geometry };
  if (protocol === 'DATEX_II' || protocol === 'XML_API') return { protocol, ...adaptXml(text, source, retrievedAt, protocol), geometry };
  if (protocol === 'JSON_API') return { protocol, ...adaptJson(text, source, retrievedAt), geometry };
  return {
    protocol: 'HTML_PDF',
    items: [],
    geometry: geometry.coordinates ? geometry : emptyGeometry(),
    observation: 'HTML_OR_PDF_RETRIEVED',
    legal_effect: 'NONE',
  };
}

async function adaptRss(text, source, retrievedAt) {
  try {
    const feed = await rss.parseString(text);
    const items = (feed.items || []).slice(0, 50).map((item, index) => ({
      id: item.guid || item.id || item.link || `${source.source_id}:${index}`,
      title: item.title || null,
      url: item.link || source.url,
      published_at: item.isoDate || item.pubDate || null,
      summary: item.contentSnippet || item.content || null,
      syndicated_from: item.link || null,
    }));
    return { items, observation: 'RSS_ITEMS', legal_effect: 'NONE', retrieved_at: retrievedAt };
  } catch {
    return { items: [], observation: 'RSS_PARSE_FAILED', legal_effect: 'NONE', retrieved_at: retrievedAt };
  }
}

function adaptXml(text, source, retrievedAt, protocol) {
  const situations = [...text.matchAll(/<(?:[\w]+:)?situation\b[^>]*>([\s\S]*?)<\/(?:[\w]+:)?situation>/gi)].slice(0, 50);
  const items = situations.map((match, index) => {
    const block = match[1];
    const id = /<(?:[\w]+:)?situation(?:Record)?\b[^>]*\bid="([^"]+)"/i.exec(match[0])?.[1] || `${source.source_id}:situation:${index}`;
    const title = /<(?:[\w]+:)?(?:comment|value|name)>\s*([^<]{1,200})\s*</i.exec(block)?.[1] || null;
    return { id, title, url: source.url, published_at: /<(?:[\w]+:)?situationRecordCreationTime>\s*([^<]+)\s*</i.exec(block)?.[1] || null, summary: title };
  });
  return { items, observation: protocol === 'DATEX_II' ? 'DATEX_SITUATIONS' : 'XML_RETRIEVED', legal_effect: 'NONE', retrieved_at: retrievedAt };
}

function adaptJson(text, source, retrievedAt) {
  try {
    const value = JSON.parse(text);
    const rows = Array.isArray(value) ? value : Array.isArray(value.items) ? value.items : Array.isArray(value.features) ? value.features : [];
    const items = rows.slice(0, 50).map((item, index) => ({
      id: String(item.id || item.properties?.id || `${source.source_id}:${index}`),
      title: item.title || item.properties?.title || item.name || null,
      url: item.url || item.link || source.url,
      published_at: item.published_at || item.updated || null,
      summary: item.summary || item.description || null,
    }));
    return { items, observation: 'JSON_RECORDS', legal_effect: 'NONE', retrieved_at: retrievedAt };
  } catch {
    return { items: [], observation: 'JSON_PARSE_FAILED', legal_effect: 'NONE', retrieved_at: retrievedAt };
  }
}

export function findingsFromAdapter(adapted, source, previousIds = new Set()) {
  const findings = [];
  for (const item of adapted.items || []) {
    const dedupe_key = `${source.jurisdiction}|${source.source_id}|${item.id}`;
    if (previousIds.has(dedupe_key)) continue;
    findings.push({
      dedupe_key,
      id: item.id,
      jurisdiction: source.jurisdiction,
      source_id: source.source_id,
      source_url: item.url || source.url,
      title: item.title,
      published_at: item.published_at,
      protocol: adapted.protocol,
      verification_state: source.role === 'PRIMARY' ? 'UNVERIFIED' : 'UNVERIFIED',
      legal_effect: 'NONE',
      geometry: adapted.geometry,
      note: 'Retrieved observation only; not a verified driving ban and not confirmation that the road is open.',
    });
  }
  return findings;
}
