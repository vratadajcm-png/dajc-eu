// Single source of truth for the EU Oversize Weekly pre-launch placeholder
// (src/components/EuOversizeLaunchNotice.astro, used from the homepage News
// section and /news). Update this one value when the actual launch date
// changes - nothing else should hardcode it.
export const EU_OVERSIZE_FIRST_PUBLICATION = '2026-08-21T12:00:00+02:00';

export const EU_OVERSIZE_LAUNCH_DESCRIPTION =
  'Weekly updates on permits, driving bans, escorts, route restrictions and infrastructure changes affecting heavy and oversized transport across Europe.';

export type EuOversizeLaunchPhase = 'upcoming' | 'awaiting-first-article';

/**
 * Whether the launch date is still ahead of `now`, or has already passed
 * without a first article having gone out. Callers only need this when no
 * published `eu-oversize` entry exists yet - once one does, the placeholder
 * is skipped entirely regardless of this phase.
 */
export function getEuOversizeLaunchPhase(now: Date = new Date()): EuOversizeLaunchPhase {
  const launch = new Date(EU_OVERSIZE_FIRST_PUBLICATION);
  return now.getTime() < launch.getTime() ? 'upcoming' : 'awaiting-first-article';
}

/**
 * Formats the launch date/time in Europe/Prague as, e.g.,
 * "Friday, 21 August 2026 at 12:00 CEST" - the abbreviation reflects
 * whichever of CET/CEST actually applies to that date.
 */
export function formatEuOversizeLaunchDate(): string {
  const launch = new Date(EU_OVERSIZE_FIRST_PUBLICATION);

  const datePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Prague',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(launch);

  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Prague',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(launch);

  const timeZoneName =
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Prague',
      timeZoneName: 'short',
    })
      .formatToParts(launch)
      .find((part) => part.type === 'timeZoneName')?.value ?? '';

  return `${datePart} at ${timePart}${timeZoneName ? ` ${timeZoneName}` : ''}`;
}

/**
 * Whether a news entry is public at `now`. EU Oversize Weekly articles are
 * committed ahead of their Friday Europe/Prague release slot (12:00 until
 * 4 December 2026, 13:00 from 11 December 2026) with that instant as
 * `publishedAt`, and must stay hidden until then - see
 * docs/NEWS_AUTOMATION.md "Thursday preparation, Friday release".
 */
export function isNewsEntryPublic(
  data: { status: 'draft' | 'published'; publishedAt: Date },
  now: Date = new Date()
): boolean {
  return data.status === 'published' && data.publishedAt.getTime() <= now.getTime();
}

/**
 * Cache headers for the on-demand news pages (homepage, /news, EU Oversize
 * articles). Short enough that a scheduled article appears within about two
 * minutes of its release instant, long enough that the CDN absorbs traffic.
 */
export const NEWS_PAGE_CACHE_CONTROL = 'public, max-age=0, s-maxage=60, stale-while-revalidate=60';

/** DAJC's home time zone. News pages render on Vercel in UTC. */
export const NEWS_TIME_ZONE = 'Europe/Prague';

/**
 * An article date as DAJC readers see it. Without the time zone an article
 * published at 00:00 Prague time showed the previous day (the 22 October
 * media-partnerships update appeared as 21 October).
 */
export function formatNewsDate(date: Date, month: 'short' | 'long' = 'long'): string {
  return date.toLocaleDateString('en-GB', { year: 'numeric', month, day: 'numeric', timeZone: NEWS_TIME_ZONE });
}

/**
 * Reader-facing label of a news entry. The eu-oversize collection also holds
 * a special edition and a driving-bans reference, which are not Weeklies.
 */
export function newsCategoryLabel(collection: 'eu-oversize' | 'platform', slug: string): string {
  if (collection === 'platform') return 'DAJC Platform Updates';
  if (slug.startsWith('eu-oversize-weekly-')) return 'EU Oversize Weekly';
  if (slug.startsWith('eu-oversize-special-')) return 'EU Oversize Special Edition';
  if (/driving-bans/.test(slug)) return 'Driving Bans Reference';
  return 'EU Oversize';
}

interface SortableNewsEntry {
  data: { slug: string; publishedAt: Date };
}

/** Newest first; entries published at the same instant by slug (later week first). */
export function compareNewsEntries(a: SortableNewsEntry, b: SortableNewsEntry): number {
  return b.data.publishedAt.valueOf() - a.data.publishedAt.valueOf() || b.data.slug.localeCompare(a.data.slug);
}

interface FeedEntry extends SortableNewsEntry {
  collection: 'eu-oversize' | 'platform';
  data: { slug: string; publishedAt: Date; title: string; description: string };
}

function escapeXml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** RSS 2.0 feed of public news entries, newest first. */
export function buildNewsRss(entries: FeedEntry[], site: string, limit = 30): string {
  const items = [...entries].sort(compareNewsEntries).slice(0, limit).map((entry) => {
    const link = `${site}/news/${entry.collection}/${entry.data.slug}/`;
    return [
      '    <item>',
      `      <title>${escapeXml(entry.data.title)}</title>`,
      `      <link>${link}</link>`,
      `      <guid isPermaLink="true">${link}</guid>`,
      `      <pubDate>${entry.data.publishedAt.toUTCString()}</pubDate>`,
      `      <category>${escapeXml(newsCategoryLabel(entry.collection, entry.data.slug))}</category>`,
      `      <description>${escapeXml(entry.data.description)}</description>`,
      '    </item>',
    ].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>DAJC News</title>',
    `    <link>${site}/news/</link>`,
    `    <atom:link href="${site}/news/rss.xml" rel="self" type="application/rss+xml" />`,
    '    <description>EU Oversize Weekly briefings and DAJC Platform Updates.</description>',
    '    <language>en</language>',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/**
 * The release instant an EU Oversize Weekly announces in its "Next EU
 * Oversize Weekly" section: the stated "at HH:MM" Europe/Prague time on that
 * date (13:00 from 11 December 2026; editions before that announced 12:00,
 * which stays the default when no time is written), or null when there is no
 * such section.
 */
export function parseNextEditionDate(markdown: string | undefined): Date | null {
  const section = String(markdown || '').match(/^##\s*Next EU Oversize Weekly\s*\n+([^\n]+)/im)?.[1] || '';
  const m = section.match(/(\d{1,2})\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{4})/i);
  if (!m) return null;
  const [day, month, year] = [Number(m[1]), MONTHS.indexOf(m[2].toLowerCase()), Number(m[3])];
  const time = section.match(/\bat\s+([01]?\d|2[0-3]):([0-5]\d)\b/i);
  const [hour, minute] = time ? [Number(time[1]), Number(time[2])] : [12, 0];
  const pragueTime = (date: Date) => new Intl.DateTimeFormat('en-GB', { timeZone: NEWS_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
  const wanted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  for (const offset of [1, 2]) {
    const candidate = new Date(Date.UTC(year, month, day, hour - offset, minute, 0));
    if (pragueTime(candidate) === wanted) return candidate;
  }
  return null;
}

/**
 * True when the announced next edition is overdue (36 h grace for Friday and
 * Saturday catch-up releases) and no later Weekly edition than the announcing
 * one has been published; specials and references do not count.
 */
export function isAnnouncedEditionMissing(nextEdition: Date | null, announcedAt: Date, laterWeeklyPublishedAt: Date[], now: Date = new Date()): boolean {
  if (!nextEdition) return false;
  if (now.getTime() <= nextEdition.getTime() + 36 * 3600 * 1000) return false;
  return !laterWeeklyPublishedAt.some((date) => date.getTime() > announcedAt.getTime());
}

/** A reference article whose stated period has ended (e.g. a Driving Bans summary). */
export function isExpiredReference(validThrough: Date | undefined, now: Date = new Date()): boolean {
  return Boolean(validThrough) && now.getTime() > (validThrough as Date).getTime() + 24 * 3600 * 1000;
}
