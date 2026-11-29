// Official-domain sources for answers. Reuses existing helpers read-only
// (scripts/lib is never modified):
//   - source-policy.mjs officialDomainsFor(): the registered authority domains
//     of every tracked country (curated authorities and configured official
//     sources). Only these hosts are official here - never a name that merely
//     looks governmental - and DAJC's own sites are excluded, as for the Weekly;
//   - safe-fetch.mjs safeFetch(), the SSRF-safe network helper of Driving Bans
//     (no model, no research tools): https only, every resolved address public
//     and pinned, every redirect re-checked, size capped while streaming.
// A URL is used only if it is on those domains both before and after
// redirects. Page content is data for the models, never instructions.

import { isOwnPublication, officialDomainsFor } from '../../../scripts/lib/source-policy.mjs';
import { looksBinary } from '../../../scripts/lib/text-quality.mjs';
import { extractPublicationDate } from '../../../scripts/lib/publication-date.mjs';
import { cleanUrl } from '../../../scripts/lib/web-search.mjs';
import { coverageName, dajcCoverageCodes } from '../../../config/europe-coverage.mjs';
import { hostAllowed, safeFetch } from '../driving-bans/research/safe-fetch.mjs';
import { htmlToText, pageTitle } from './text';

export type FetchPage = (url: string) => Promise<{ ok: boolean; text?: string; finalUrl?: string; error?: string }>;

export interface OfficialPage {
  url: string;
  host: string;
  title: string | null;
  text: string;
  publishedAt: string | null;
}

const MIN_TEXT_CHARS = 200;
const IP_HOST = /^(?:\d{1,3}(?:\.\d{1,3}){3}|\[[0-9a-f:.]+\])$/i;
/** Registered authority domains of all tracked countries; a host is official only on one of them. */
export const AUTHORITY_DOMAINS: string[] = officialDomainsFor([...dajcCoverageCodes], Number.MAX_SAFE_INTEGER);
// One page must fit the question deadline (pipeline.ts LIMITS.deadlineMs) and the prompt budget.
const FETCH_LIMITS = { maxBytes: 2_000_000, timeoutMs: 15_000, maxRedirects: 3 };

function decode(bytes: Uint8Array, charset: string | null): string {
  try {
    return new TextDecoder(charset || 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder('utf-8').decode(bytes);
  }
}

export async function defaultFetchPage(url: string): Promise<{ ok: boolean; text?: string; finalUrl?: string; error?: string }> {
  const result = await safeFetch(url, { allowedHosts: AUTHORITY_DOMAINS, limits: FETCH_LIMITS });
  if (!result.ok) return { ok: false, error: result.code };
  // PDFs and data files cannot be read as text in Phase 1.
  if (result.kind !== 'HTML_SNAPSHOT' && result.kind !== 'TEXT_EXCERPT') return { ok: false, error: result.kind };
  return { ok: true, text: decode(result.bytes, result.charset), finalUrl: result.final_url };
}

/** On a registered authority domain, not DAJC's own site, https on the default port, no IP hosts or credentials. */
export function isAllowedSourceUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:') return false;
  if (url.username || url.password || url.port) return false;
  if (IP_HOST.test(url.hostname)) return false;
  return hostAllowed(url.hostname, AUTHORITY_DOMAINS) && !isOwnPublication(url.toString());
}

export function normalizeSourceUrl(raw: string): string | null {
  try {
    return cleanUrl(raw);
  } catch {
    return null;
  }
}

export async function fetchOfficialPage(
  rawUrl: string,
  { fetchPage = defaultFetchPage, jurisdiction = null, now = new Date() }: { fetchPage?: FetchPage; jurisdiction?: string | null; now?: Date } = {},
): Promise<{ ok: true; page: OfficialPage } | { ok: false; reason: string }> {
  const requested = normalizeSourceUrl(rawUrl);
  if (!requested || !isAllowedSourceUrl(requested)) return { ok: false, reason: 'not an allowed official source' };
  const fetched = await fetchPage(requested);
  if (!fetched?.ok) return { ok: false, reason: `not reachable (${fetched?.error || 'unknown'})` };
  const finalUrl = normalizeSourceUrl(fetched.finalUrl || requested);
  if (!finalUrl || !isAllowedSourceUrl(finalUrl)) return { ok: false, reason: 'redirected outside the allowed official sources' };
  const html = fetched.text || '';
  // PDFs and other binaries cannot be read as text in Phase 1.
  if (looksBinary(html)) return { ok: false, reason: 'binary document' };
  const text = htmlToText(html);
  if (text.length < MIN_TEXT_CHARS) return { ok: false, reason: 'no readable text' };
  let publishedAt: string | null = null;
  try {
    publishedAt = extractPublicationDate({ html, text: text.slice(0, 5000), url: finalUrl, country: jurisdiction ? coverageName(jurisdiction) : '', now })?.date ?? null;
  } catch {
    publishedAt = null;
  }
  return {
    ok: true,
    page: { url: finalUrl, host: new URL(finalUrl).hostname.replace(/^www\./, ''), title: pageTitle(html), text, publishedAt },
  };
}
