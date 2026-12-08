# News automation

> Canonical editorial rules: `docs/DAJC_WEEKLY_INTELLIGENCE_SPEC.md`. This file contains implementation notes only; if wording conflicts, the canonical spec wins.

> Publication governance: [MAIN_PROTECTION.md](MAIN_PROTECTION.md). Raw data
> persists on `automation/oversize-data`; articles require reviewed PRs into
> `main`. A successful preparation run does not itself publish an article.

How the `/news` system on dajc.eu works: the content model, the daily EU
Oversize monitor, the Friday publication pipeline, and how to author a
DAJC Platform Update. The site itself is a static Astro build (see the
root `README.md`); this document covers the News-specific pieces added on
top of it.

## Architecture overview

```
config/oversize-sources/index.mjs   registry of European official sources (legacy crawler, OVERSIZE_DISCOVERY=official)
data/oversize/<ISO week>/           raw findings gathered during that week
  findings.json
scripts/
  oversize-monitor.mjs              Mon/Wed + Thursday refresh: web search (default) / official sources -> data/oversize
  generate-weekly-article.mjs       thursday: data/oversize -> content/news
  publish-gate-commit.mjs           article PR / data-only branch gate
  automation-data.mjs               fixed-JSON data branch import/persistence
  lib/
    findings.mjs                    finding shape, dedup key, status, cross-week history
    web-search.mjs                  web-search discovery; every hit verified against its own page
    fetch-source.mjs                RSS + official-HTML fetch, classification, publication date
    publication-date.mjs            source publication date (metadata/feed/label/text/URL)
    relevance-filter.mjs            shared "is this an operational restriction" gate
    transport-domain.mjs            heavy/oversize-transport scope gate (+ broad ingestion check)
    weekly-driving-ban-policy.mjs   general HGV bans are out of Weekly scope
    weekly-eligibility.mjs          THE Weekly eligibility rules (freshness, scope, no repeats, ...)
    previous-editions.mjs           sources already cited by earlier editions
    select-candidates.mjs           eligibility + ranking before verification/AI
    verify-candidates.mjs           eligibility (again) + source reachability
    date-validation.mjs             deterministic validFrom/validTo vs. target-week checks
    critical-floor.mjs              required critical developments (coverage check only)
    article-writer.mjs              structured-output Claude call, hardened prompt
    mock-generator.mjs              free local stand-in for article-writer.mjs
    cross-validate.mjs              drops any development whose sourceUrl wasn't verified
    generated-item-filter.mjs       re-applies every rule to each model-returned item
    render-article.mjs              validated JSON -> frontmatter + Markdown
    quality-gate.mjs                pre-publish blocking checks (maximums, dedup, eligibility, ...)
    article-schema.mjs              zod schema mirroring src/content.config.ts
    publish-gate.mjs                publish-vs-data-only commit decision + week extraction
    store.mjs / week.mjs            file I/O and ISO-week helpers
src/content/news/eu-oversize/       published (and draft template) articles
src/content/news/platform/          published (and draft template) articles
src/content.config.ts               Astro content collection schema
.github/workflows/
  daily-oversize-monitor.yml
  publish-weekly-oversize.yml       Thursday preparation + Fri/Sat recovery, idempotent
  watchdog-weekly-oversize.yml      Thursday evening / Friday morning safety net; after the Friday slot and on Saturday it fails on an unmerged edition PR or open PRs of past weeks
```

The homepage renders `News` before `Integration ecosystem`, so current
operational intelligence is visible before the provider directory. The
system reuses the global DAJC styles and does not alter the hero or header.

## Permanent two-pass European source discovery (23 October 2026)

The canonical policy is in `DAJC_WEEKLY_INTELLIGENCE_SPEC.md` §2 and §11. The **single existing** `oversize-monitor.mjs` / `web-search.mjs` implementation now searches official sources first in each geographic group; if fewer than 3 usable primary reports are retrieved, it runs a second unrestricted, multilingual industry/professional news search. The second pass spans specialist abnormal-load/oversize media, general truck/haulage journalism, driver and dispatcher information, transport-company/operator news, fleet and heavy-haul equipment, OEM and telematics sites. There is no static publisher allowlist for the fallback; only DAJC's geographic limits remain fixed.

`scripts/lib/source-policy.mjs` classifies official vs industry sources, sets `MIN_PRIMARY_ITEMS_BEFORE_FALLBACK = 3` (a research expansion trigger, not an output quota) and marks industry reports. The generator preserves the original publisher and outputs visibly attributed `Industry report` citations, explicitly calling for official checks on reported binding transport restrictions. Original web pages still must be readable and timely, with subject/region/date relevance proven by their own content; a media item doesn't need additional independent official corroboration for routine professional/business intelligence. A model's URL/date assertion alone cannot substitute for the page.

The original editorial maximums (30 lead + 15 Rest), zero filler requirement, expiry, dedup, no general Driving Bans and >30-day closure threshold still apply. This changes existing source discovery, selection and presentation only; it does not create a second publication workflow or change GitHub security gates.

## Editorial rules

All editorial rules - scope (tachograph-using goods vehicles from 3.5 t, oversize/abnormal
transport first), freshness (7 days back, one month ahead), exclusions,
closure duration, driving-ban scope, counts and article structure - are
stated once, in [`DAJC_WEEKLY_INTELLIGENCE_SPEC.md`](DAJC_WEEKLY_INTELLIGENCE_SPEC.md).
They are enforced in code by `scripts/lib/weekly-eligibility.mjs` and
`scripts/lib/quality-gate.mjs` and given to the model in
`scripts/lib/article-writer.mjs`. This file does not repeat them.

## Content model

Every article is a Markdown file with YAML frontmatter, validated by
`src/content.config.ts` (Astro Content Collections) at build time:

```yaml
title: string
description: string
slug: string
category: "eu-oversize" | "platform"
publishedAt: date
updatedAt: date            # optional
language: string            # default "en"
author: string               # default "DAJC"
status: "draft" | "published"
sources:                     # optional for platform, required for eu-oversize in practice
  - name: string
    url: string
tags: [string]                # optional
coverImage: string             # optional
```

Only `status: published` articles are shown on the site (`getCollection(...,
({data}) => data.status === 'published')` in every page that lists
articles). `draft` articles build fine but are invisible - that's how the
`example-template.md` files in each category work: copy one, fill it in,
flip `status` to `published`.

Files live under `src/content/news/eu-oversize/*.md` and
`src/content/news/platform/*.md`. The URL is derived from the frontmatter
`slug` field (not the filename), at `/news/eu-oversize/<slug>` or
`/news/platform/<slug>`.

## EU Oversize findings

A "finding" is one structured, sourced fact about a permit/ban/escort/
border/infrastructure/market change - the raw material the Friday article
is synthesized from. Stored per ISO week at
`data/oversize/<YYYY-Www>/findings.json`:

```json
{
  "week": "2026-W34",
  "updatedAt": "2026-08-18T10:09:05.000Z",
  "findings": [
    {
      "id": "a1b2c3d4e5f6a7b8",
      "country": "Germany",
      "region": null,
      "location": "A3",
      "type": "bridge_restriction",
      "title": "...",
      "summary": "...",
      "validFrom": null,
      "validTo": null,
      "impact": null,
      "recommendedAction": null,
      "sourceName": "...",
      "sourceUrl": "...",
      "confidence": "unverified",
      "status": "new",
      "firstSeenAt": "2026-08-17T06:00:11.000Z",
      "lastCheckedAt": "2026-08-18T06:00:07.000Z"
    }
  ]
}
```

Supported `type` values (`scripts/lib/findings.mjs`): `permit_change`,
`permit_system`, `driving_ban`, `escort_requirement`, `police_escort`,
`border_restriction`, `bridge_restriction`, `tunnel_restriction`,
`route_restriction`, `road_closure`, `roadworks`, `infrastructure`,
`operational_change`, `equipment`, `market`.

### Deduplication and status

Each finding's `id` is a stable hash of `country + region + location +
type + source` (`findingKey()` in `scripts/lib/findings.mjs`) - the same
underlying real-world change always maps to the same `id` across daily
runs, regardless of small wording changes in the title/summary. Every
daily run merges newly-fetched candidates into the existing week's map by
this key:

- not seen before -> `new`
- seen before, title/summary/validTo/impact changed -> `updated`
- seen before, unchanged -> `active`
- `validTo` date has passed -> `expired`

A finding never becomes multiple records just because it was re-scraped
on Monday, Wednesday and Friday - it's one record whose `status` and
`lastCheckedAt` evolve. Each ISO week has its own findings file, so the
monitor also loads the previous six weeks as discovery history (by source
URL): a page first seen weeks ago keeps that `firstSeenAt` and is not "new"
again on Monday. Every finding also carries `publishedAt` /
`publishedAtSource` - the date the official source published it (page
`datePublished`/publication metadata, feed date, a labelled or leading date
in the text, or a date in the URL; `scripts/lib/publication-date.mjs`), or
`null` when there is no evidence. A PDF or other binary document fetched as
a detail page is never read as text (`scripts/lib/text-quality.mjs`): the
listing title and the URL date are kept, and binary bytes can neither match
relevance keywords nor reach the model. `superseded` is reserved for a human/AI-identified
case where one finding fully replaces another (not yet automated - see
Troubleshooting).

### Relevance filtering

`scripts/lib/fetch-source.mjs` applies a relevance gate before anything
becomes a finding at all: an item must either match one of the specific
transport-restriction patterns (driving ban, escort, border, bridge/
tunnel, closure, roadworks, permit, route) or, if it only reaches the
generic "infrastructure" fallback, additionally mention clear heavy/
oversize-transport context (HGV, truck, freight, weight/height/axle
limit, toll, motorway...). This was tuned against real data during
development - several police feeds (`de-polizei-blaulicht`, `pl-policja`,
`uk-npcc`, `xk-kosovopolice`) turned out to publish almost entirely
unrelated content; don't be surprised if they contribute 0 findings on
most days.

The actual exclusion logic lives in `scripts/lib/relevance-filter.mjs`
(`checkOperationalRelevance`), shared between two independent call sites:

1. **Ingestion** (`fetch-source.mjs`, daily monitor) - the cheapest, first
   gate: a stuck-lorry incident or a procurement notice should never even
   enter `data/oversize/<week>/findings.json`.
2. **Weekly verification** (`verify-candidates.mjs`, Friday pipeline) - runs
   the same check again, independently, before a candidate can reach the
   Claude call. This exists because a candidate may already be sitting in
   `data/oversize` from before this filter existed (or under a looser
   version of it) - see "Incident: the first published W35 article" below.

Blocked as generic crime/administrative noise: weapons, arrests, court
proceedings, and similar. Blocked as "individually true but not an ongoing
restriction": one-off vehicle breakdowns/stuck vehicles, one-off accidents/
collisions, theft reports, procurement/tender notices, and unconfirmed
planned/future works (see `NON_RESTRICTION_PATTERNS` in
`relevance-filter.mjs` for the exact patterns and reasons).

## Source configuration

`config/oversize-sources/index.mjs` exports `oversizeSources`, an array of:

```js
{
  id: 'no-vegvesen',
  country: 'NO',                    // ISO 3166-1 alpha-2
  authority: 'Statens vegvesen',
  name: 'Statens vegvesen - Nyheter',
  url: 'https://www.vegvesen.no',
  feedUrl: 'https://www.vegvesen.no/rss',  // optional, set only when confirmed working
  htmlUrls: ['https://.../traffic'],        // optional preferred official HTML listings
  type: 'national-road-authority',   // see SourceType in the file for the full list
  priority: 1,                        // 1 = high, 3 = supplementary
}
```

This is the official-source discovery layer for the mandatory DAJC geographic coverage registry. RSS/Atom is optional and is never considered complete on its own. For every configured authority, `fetch-source.mjs` checks both the feed (when available) and the authority's official HTML/news/traffic pages, enriches candidate links from their detail pages, merges the channels and deduplicates by source URL. External-domain links are rejected by the HTML adapter, so web discovery does not silently turn into an unofficial aggregation layer.

### How to add a new source

1. Add the authority's official `url` to `config/oversize-sources/index.mjs`.
2. If a verified RSS/Atom feed exists, add `feedUrl`; if a dedicated official
   traffic/news listing is better than the homepage, add it to `htmlUrls`.
3. Run `npm run oversize:monitor` and confirm the source reports `via feed`
   or `via html` rather than `UNAVAILABLE`, with a sensible item count.
4. If the source is noisy, tighten the source URL and/or the shared relevance
   rules. Do not solve coverage gaps by adding unofficial aggregators when an
   official source exists.

Slovakia is covered through Slovenská správa ciest' official press-release page. The previously rejected NDS RSS feed remains intentionally unused because its CMS date handling was not trusted.

## Driving Bans are not a Weekly source

General HGV/truck driving bans are published by the separate DAJC Driving
Bans system (`/driving-bans`, `data/driving-bans/canonical.json`,
`config/driving-ban-calendars/`, `docs/DRIVING_BANS_CANONICAL.md`). The
Weekly generator does not import that calendar in any form - the former
`scripts/lib/driving-ban-calendar.mjs` bridge was removed, and
`scripts/lib/__tests__/weekly-editorial-contract.test.mjs` fails if any
Weekly pipeline file imports `driving-ban-calendars` again. A monitored
restriction that explicitly concerns exceptional/oversize transport (for
example a changed abnormal-load movement window) can still qualify through
the normal monitor and eligibility rules.

## Daily monitoring

`scripts/oversize-monitor.mjs` (`npm run oversize:monitor`):

1. Computes the current ISO week (e.g. `2026-W34`).
2. Loads `data/oversize/2026-W34/findings.json` if it exists.
3. **Web search (default, `OVERSIZE_DISCOVERY=web`).** Runs Perplexity Search
   API requests with short local-language keyword queries per region group in
   `SEARCH_GROUPS` (`scripts/lib/web-search.mjs`; Central Europe country by
   country first) and classifies the leads with Claude Haiku. OpenAI is not
   used. Every returned URL is fetched;
   the finding's title, text and publication date come from that page, not
   from the model. Unreachable pages, PDFs and pages without relevant road freight (tachograph-using vehicles from 3.5 t)
   or oversize context are dropped with a logged reason; a failed search is
   logged as `UNAVAILABLE` and the jurisdictions it covers are recorded as
   `checked-source-availability-limited`. Classifier model:
   `CLAUDE_CLASSIFIER_MODEL` (default `claude-haiku-5-5`).
4. **Official-source crawler (`OVERSIZE_DISCOVERY=official` or `both`).**
   For every configured source, prefers a verified RSS/Atom endpoint and
   falls back to the authority's official HTML page/listing, then classifies
   and relevance-filters each item into a candidate finding.
5. Merges candidates into the existing findings by dedup key
   (`mergeFindings`), then marks anything whose `validTo` has passed as
   `expired` (`markExpired`).
6. Writes the result back to `data/oversize/2026-W34/findings.json`.

Runs on Monday and Wednesday via `.github/workflows/daily-oversize-monitor.yml`
(06:00 UTC) and commits changed JSON data to `automation/oversize-data`. Never
touches `content/news`. Each run searches the last 7 days, so these two runs
plus Thursday's final refresh cover the week; scheduled publication retries
reuse findings written in the last 18 hours (`OVERSIZE_REFRESH_MAX_AGE_HOURS`)
instead of searching again. A manual run (correction, preview) always
searches again.

**Cost profile (lowest-cost default, 24 October 2026).** Discovery uses the
Perplexity Search API ($5 per 1,000 requests; up to five queries per request
are billed as one) and classifies the leads with Claude Haiku 5.5
(`CLAUDE_CLASSIFIER_MODEL`, $0.10 / $0.50 per million tokens) at low effort.
Focuses share one request where every language fits (52 requests per full
run instead of 76). Writing the edition and the final review stay on
`CLAUDE_REVIEW_MODEL` (one or two calls a week). OpenAI is not used: its
web search cost $25 per 1,000 calls plus gpt-4.1 tokens, and OpenAI and the
Perplexity Sonar path (which used the OpenAI client library) were removed on
24 October 2026.

### Run it manually

```bash
npm run oversize:monitor
```

Or trigger the GitHub Action from the Actions tab (`workflow_dispatch`) /
`gh workflow run daily-oversize-monitor.yml`.

## Vercel: skipping data-only deployments

The daily monitor saves to `automation/oversize-data`, while X state is
saved to `automation/x-publications`. These pushes do not change `main` or
public content. Keep the ignored build step configured to avoid unnecessary
preview builds for data-only pushes.

`scripts/vercel-ignore-build.sh` is written for exactly this: Vercel's
"Ignored Build Step" project setting runs a shell command before every
build and skips the deploy if that command exits `0` (any other exit code
lets the build proceed - this is Vercel's own convention, not something
this script invented). The script diffs the triggering commit against its
parent and exits `0` (skip) only when every changed path is under
`data/oversize/` or is `data/x-publications.json` - any other change (a real code/content push, e.g. from
the Friday publish workflow or a manual edit) proceeds with a normal
build and deploy.

**One-time setup (Vercel dashboard, not part of this repo's config):**
Project -> Settings -> Build & Development Settings -> Ignored Build Step
-> Command, set it to:

```
bash scripts/vercel-ignore-build.sh
```

Safe-by-default: if the script can't determine the diff for any reason
(e.g. an unexpectedly shallow clone), it exits non-zero and lets the
build proceed - a wasted build costs a little CI time, a wrongly-skipped
production deploy would silently leave the live site stale, which is far
worse. This is the only Vercel-side configuration this project needs;
everything else (build command, output directory, framework preset) uses
Vercel's standard Astro defaults.

## Weekly synthesis (Friday pipeline)

The public release is **Friday at 13:00 Europe/Prague** (from the W51 edition,
11 December 2026; editions up to W50 kept their historical 12:00 slot). The
one schedule lives in `PUBLICATION_SCHEDULE` in
`scripts/lib/next-publication.mjs`; the generator, the idempotency check, the
watchdog and the public verification all read it.

### Thursday preparation, Friday 13:00 release

GitHub delivers this repository's scheduled runs hours late (about four
hours since late August 2026: Friday "10:00 UTC" crons started around
14:00 UTC, and the W38/W39 editions only went out thanks to hand-made
emergency workflows). Any design that needs a runner *at* 13:00 is
therefore unreliable, and redundant crons don't help because they all share
the same delayed scheduler.

The pipeline is split instead:

1. **Preparation (Thursday).** `publish-weekly-oversize.yml` runs on Thursday
   early morning, with Thursday retries, a Friday-early retry and the
   independent `watchdog-weekly-oversize.yml` (Thursday evening, Friday
   early). The generator writes the article with
   `publishedAt` = the Friday 13:00 Europe/Prague instant as a UTC timestamp
   (e.g. `2026-12-11T12:00:00.000Z`, CET/CEST handled by
   `publicationSlotFor()` in `scripts/lib/next-publication.mjs`). It opens a
   PR. A Claude-approved edition is merged by the workflow once the PR's
   required CI passes, unattended when the PR is opened with
   `DAJC_WEEKLY_PR_TOKEN`; any other PR, and every PR without that token,
   waits for the owner to approve its pending workflows and merge it before
   Friday 13:00. Only that merge deploys the article to production. The findings behind the edition are
   saved on `automation/oversize-data` as well, so closing a rejected PR does
   not lose them. After the slot (Friday 13:37 CET / 14:37 CEST, Saturday) the
   watchdog fails while the edition PR, including a `-retry-<run>` PR, is
   still unmerged, and while an edition PR of a past week remains open.
   Retained rejection archives - draft PRs carrying
   `DAJC_WEEKLY_STATE:EDITORIAL_REJECTED` (or `BLOCKED`) and no approval
   marker - are evidence, not unresolved editions: they never block the
   watchdog or the public verification (`isArchivedRejection()` in
   `scripts/lib/publish-gate.mjs`).

   The release step (`scripts/merge-reviewed-weekly.mjs`) first waits up to
   15 minutes for GitHub to *create* the required `application-validate` and
   `news-validate` checks (the W50 merge failed with "Cannot read main
   required checks" seconds after the PR opened), then for them to pass. It
   merges only the approved head (`--match-head-commit`), never with
   `--admin`, and still refuses a branch whose required checks never appear.
   The run reports "verified delivery" only when the separate public
   verification step succeeded.
2. **Release (Friday 13:00, no job involved).** The homepage, `/news` and
   `/news/eu-oversize/<slug>` are rendered on demand (`prerender = false`)
   and filter with `isNewsEntryPublic()` (`src/config/news.ts`): an article
   is shown only once `publishedAt` has passed. Before that the article URL
   returns 404. Responses are CDN-cached with
   `s-maxage=60, stale-while-revalidate=60`, so the edition appears within
   about two minutes of 13:00.

If the quality gate rejects the edition, publication stops. A structured
Claude veto can trigger the bounded recovery described below. A late edition
retains its intended Friday slot as `scheduledPublicationAt`, but its
`publishedAt` is no earlier than the actual late preparation. Its public copy
discloses the delayed release. The GitHub merge/deployment and first successful
public verification provide the separate evidence of real availability; the
original missed slot must never be presented as an on-time publication.

Every trigger runs `scripts/check-weekly-publication.mjs` first (before
dependency installation or any paid API work). It checks for the target
week's article - the ISO week after the run's publication Friday - and
turns the run into a reported idempotent no-op if a valid article already exists
or an approved publication PR is still progressing through required CI.
A rejected or unreviewed draft is not a prepared publication. An eligible
replacement uses a distinct attempt and PR; the old draft remains an audit
record. A waiting PR is reported as not published.
`workflow_dispatch` remains available for manual dry-runs, previews (public
immediately) or emergency publication.

Because the article pages are no longer prerendered, `astro.config.mjs`
adds the EU Oversize article URLs that are public at build time to the
sitemap; a prepared article joins the sitemap on the next deploy after its
release.

A successful scheduled run opens a content PR; review, passing CI and merge
into `main` are required for the existing Vercel Git integration to deploy it -
no separate deployment step exists or is needed in this repository (see
"Vercel: skipping data-only deployments" above for why a *data-only*
commit is prevented from triggering a wasted rebuild; a real article
commit always proceeds to a normal build+deploy).

### Editorial Recovery and audit (16 November 2026)

The binding recovery policy is in [the canonical specification, §8](DAJC_WEEKLY_INTELLIGENCE_SPEC.md#8-publication-schedule-and-preview).
`recover-weekly-after-veto.mjs` permits at most three total generations per
preparation: the initial candidate and two repairs. It consumes a complete
structured Claude veto bound to the exact article SHA-256, excludes the exact
cited URLs with `supported=false` (all of them if necessary, leaving only the
remaining verified pool) and hands the bounded, sanitised blocking reasons to
the writer as correction constraints (`OVERSIZE_EDITORIAL_FEEDBACK`). Each
repair reruns the ordinary generator, source verification, deterministic gates
(including `legal-claim-guard.mjs`), build and an independent Claude review of
the new bytes. It cannot repair by inventing claims or lowering source quality.
An ambiguous/incomplete veto, a repair identical to a rejected draft
(`DUPLICATE_DRAFT`), no verified report left (`NO_QUALIFIED_CONTENT`) or an
API/network/build failure stops recovery. Nothing asks the model for more
reports to reach a count.

A manual `dry_run` dispatch may run from a repair branch (never preview or
correction): it simulates research, writing, review and repair in the runner
and skips every persist/commit/push/PR/merge and alert-issue step.

The runner archive is `RUNNER_TEMP/dajc-weekly-recovery/manifest.json` plus
`attempt-N.md` and `attempt-N-veto.json`. The manifest records attempt numbers,
hashes, exclusions, review reasons and results. A repeated invocation does not
reset its budget. The publication gate carries durable evidence at
`data/oversize/<target-week>/publication/<run-id>-<run-attempt>.json` in the PR.
That receipt binds the exact article path, covered week and hash to the complete
independent verdict. News CI independently validates that receipt for added or
changed final Weekly articles.

A rejected or unreviewed article is removed from the publishable content diff
and retained only as audit data in a draft PR. The PR has machine-readable
`DAJC_WEEKLY_STATE`, `DAJC_WEEKLY_ATTEMPT` and source-fingerprint markers.
Rejected bytes never become a normal content PR that a generic merge path
could accidentally release. New attempts preserve old PRs and branch history;
there is no force-push over an earlier rejection. Approved replacements close
the superseded rejected PR only once the replacement has its own valid receipt
and reviewable PR.

Scheduled retries deduplicate semantic source facts. Changes to collection
timestamps alone do not justify another paid preparation. A new controlled
preparation requires genuinely changed source data and remains subject to the
same per-preparation budget. Concurrent publication runs share the workflow
concurrency group. Before merge the release script rechecks required CI, the
approval marker and expected current PR head, then uses GitHub's atomic
`--match-head-commit` guard within normal main protection.

For an explicit late repair, use `node scripts/generate-weekly-article.mjs
--target-week 2026-W47` or set `OVERSIZE_TARGET_WEEK=2026-W47` through the
workflow input. The shared `edition-plan.mjs` validates real ISO weeks and
calculates the original Friday release instant in Europe/Prague across CET/CEST. It reads
the original preparation-week findings together with refreshed current-week
findings. It excludes source publications later than the covered week. Covered
week, scheduled slot, real preparation and observed public availability remain
separate facts; historical publication dates are never forged.

`node scripts/verify-weekly-publication.mjs` independently checks the matching
durable approval, merged PR, required CI and Vercel deployment before checking
the canonical direct article URL, a single `/news` card and a single RSS item.
The headline, publication date and citations must match. Before the release
slot those public surfaces must omit the article. By default it verifies the
latest due edition: the previous Friday's edition on Monday–Thursday, then the
new edition from its Friday release slot (13:00 Prague from 11 December 2026). `--target-week YYYY-Www` or
`OVERSIZE_TARGET_WEEK` pins a check to a specific edition. The separate cheap
idempotency checker uses `OVERSIZE_CHECK_MODE=watchdog` for due-week selection.

Verification makes eight attempts by default with 20-second delays and
20-second request timeouts. `WEEKLY_VERIFY_ATTEMPTS` is capped at 24 and
`WEEKLY_VERIFY_DELAY_MS` at 30000. Unique verification query parameters and
`Cache-Control: no-cache, no-store` / `Pragma: no-cache` avoid stale cached
observations. An early exposure fails immediately. A failed deployment or
public check identifies the failed step and cannot invoke another publication
route.

The original W47 withdrawal and scope-PR integration are recorded in
[WEEKLY_W47_EDITORIAL_AUDIT.md](WEEKLY_W47_EDITORIAL_AUDIT.md). That audit is
evidence of rejection, not certification of a replacement or production release.

`scripts/generate-weekly-article.mjs` (`npm run oversize:publish`):

1. Reads the **current** ISO week's monitor-derived findings (RSS and
   official HTML, gathered all week) and the sources already cited by
   earlier editions. No Driving Bans calendar is read.
2. `selectCandidates()` applies the complete deterministic eligibility
   rules (`checkWeeklyEligibility()` in `scripts/lib/weekly-eligibility.mjs`:
   operational relevance, heavy-transport scope, >30-day closure rule,
   driving-ban scope, specific development, source suitability,
   publication-date freshness, target-week dates, no repetition), logs every
   exclusion with its reason, collapses near-duplicate pages of one
   development, then ranks the survivors (recency, specificity, Central
   Europe first) with a per-source cap.
3. `verifyCandidates()` re-runs the same eligibility check and verifies
   source reachability (HEAD, falling back to GET). Every rejection is
   logged with its specific reason.
4. Calls Claude (`scripts/lib/article-writer.mjs`, structured JSON output,
   hardened system prompt - see "Hardened editorial prompt" below) to
   select, group and phrase the verified candidates into an article for the
   **upcoming** ISO week. The model is given the target week's exact ISO
   start/end dates (not just a human-readable label) and is instructed to
   copy `sourceUrl`/`sourceName` exactly from the input and never invent
   one.
5. **Cross-validates** every `sourceUrl` the model returned against the
   actual verified set (`scripts/lib/cross-validate.mjs`) - anything that
   doesn't match exactly is dropped before it can reach the article
   (defends against model drift/hallucination) - and re-applies every rule
   to each item (`scripts/lib/generated-item-filter.mjs`). If a required
   critical development was left out, one targeted call writes exactly
   that development (`generateRequiredItemsWithClaude`); nothing ever asks
   the model for "more" items to reach a count. Overflow beyond the
   maximums (30 / 15) is left out, never moved around to fill a section.
6. Renders the surviving developments into frontmatter + Markdown
   (`scripts/lib/render-article.mjs`) under **mutually exclusive**
   categories - `## Exceptional-transport movement restrictions` /
   `## Infrastructure restrictions` / `## Other operational developments` -
   followed by `## Operator checklist`, `## Sources`, and
   `## Next EU Oversize Weekly`. Each development is rendered **exactly
   once**, in exactly one category (see "Duplicate rendering" below).
7. Runs the quality gate (below). Only on success is the file written to
   `src/content/news/eu-oversize/<slug>.md` - and only if that exact path
   doesn't already exist (see "Never overwrites published content" below).
8. Runs `npm run build` to confirm the whole site still builds with the
   new article. If it fails, the just-written file is deleted and the
   script exits non-zero - the repository is left exactly as it was found.

The article's title/date range targets the week *after* the one whose
data was read (e.g. an article prepared on Thursday in ISO week 2026-W34
and released on that Friday covers 2026-W35), matching a Friday briefing
about the week ahead.

### Duplicate rendering (fixed)

The first published W35 article rendered every development under
`## Main developments` **and again** under `## Driving bans next week` or
`## Infrastructure watch`, because the old renderer treated
`isDrivingBan`/`isInfrastructure` as additive overlays instead of a single
category. `categorizeDevelopment()` in `render-article.mjs` now assigns
each development to exactly one of `bans` / `infrastructure` / `other`, in
that priority order, and each category is rendered as its own section at
most once. `scripts/lib/__tests__/render-article.test.mjs` asserts a
development's title+sourceUrl pair can never appear as a rendered report
twice, even when both flags are true.

### Hardened editorial prompt

`scripts/lib/article-writer.mjs`'s system prompt now states, as hard rules
the model must follow: only the exact target-week date range matters
(exclude anything ending before it starts or starting after it ends); never
turn an isolated accident, a stuck/broken-down vehicle, a theft report, or a
routine police incident into an "ongoing restriction"; a procurement/tender
notice is never a traffic restriction; planned/future works are not a
restriction without a confirmed traffic impact and specific dates; never
invent a bridge capacity, closure, diversion, width/height/weight limit, or
validity date not present in the supplied candidate text; return an empty
`developments` array rather than padding to a target count (the prompt
states there is NO minimum; 30 / 15 are capacities, not quotas); general HGV
driving bans are out of scope; each candidate's `publishedAt` must show it
is current; one report per real-world development; and every development
must include a concrete `recommendedAction`. The JSON schema also carries `vehicleScope`,
`timeWindow` and `exemptions` per development, and `operatorChecklist`
(array of strings) instead of a single closing paragraph.

None of this is trusted blindly - `verify-candidates.mjs` and
`quality-gate.mjs` re-check dates, relevance and structure independently in
plain code (see "Deterministic date validation" below), specifically
because a prompt-following failure must not be able to reintroduce the
class of error this fixes.

### Quality gate

Implemented in `scripts/lib/quality-gate.mjs`, called from
`generate-weekly-article.mjs` before anything is written to disk. Blocks
publication if:

- `title`, `description`, `publishedAt`, or a valid `category` is missing
  (enforced via the same zod schema shape as `src/content.config.ts`,
  duplicated in `scripts/lib/article-schema.mjs` so it can run outside
  Astro's build - keep the two in sync if the schema changes),
- `sources` is empty, or cites a URL no report in the body actually uses,
- any development item is missing a `sourceUrl`, an invalid-format
  `sourceUrl`, a `sourceName`, a `title`, or a meaningful
  `recommendedAction` (non-empty, not a placeholder like "n/a"),
- the article body is empty or under ~400 characters (suspiciously short),
- **no lead report** survived (an edition needs at least one), **more than
  30 lead reports** or **more than 15 Rest-of-Europe reports** - there is no
  other count rule,
- any item's verified record fails the Weekly eligibility rules (stale or
  undated source, out of scope, generic page, general driving ban, already
  published, police incident), or the item cites a source outside the
  verified candidate set,
- a required critical development is missing, or public text contains
  internal publishing mechanics (counts, targets, quality gates),
- **any development's `validFrom`/`validTo` doesn't overlap the target
  week** (`validateDevelopmentDateRange`, `scripts/lib/date-validation.mjs`)
  - an invalid ISO date, a reversed range, a `validTo` before the week
  starts, or a `validFrom` after the week ends, all block publication. This
  is deliberately independent of what the model was instructed to do.
- **a duplicate `sourceUrl` (primary or "Also see") or duplicate
  (normalized) title** across developments - the same restriction must
  never be rendered as two reports. Two genuinely distinct restrictions that happen to share a
  country and weekend (e.g. Austria's general ban and its additional
  summer corridor restrictions) are *not* flagged as duplicates - only an
  exact source or title repeat is.

If the gate fails, or the subsequent `astro build` fails, **no file is
written or left behind** and the script exits with a non-zero code - the
previously published site is completely unaffected.

### Safety: never publish a low-quality article just because cron ran

- **Nothing qualifies** - no findings, nothing passes the eligibility rules
  or verification, or no lead report survives synthesis - exits **0**
  (success, no article; the Actions run is green). This is the correct
  outcome for a week without genuine, verified, current developments: an
  empty week is never filled with old, generic or marginal material.
- **Something broke** - a quality-gate violation, an API error or a
  failed `astro build` - exits **1**, so it shows up as a **clearly failed**
  GitHub Actions run worth a human looking at.

Either way, the specific reason is always logged and written to
`$GITHUB_STEP_SUMMARY`, and **no partial or broken file is ever left
behind** under any of these outcomes.

### Correction of a published edition (manual)

`publish-weekly-oversize.yml` with the `correction` input regenerates the
current target edition from source data (monitor -> eligibility ->
verification -> synthesis -> post-generation filters -> quality gate ->
build). The published file is replaced only after all of that passes,
in a reviewed correction PR (`content: replace EU Oversize Weekly <week> with corrected
edition`) and with `updatedAt` set. The live edition changes only after that
PR passes CI and is approved and merged. If the regenerated edition does not
qualify (nothing passes the rules, gate or build failure), the published
edition is left untouched and the run fails with `CORRECTION BLOCKED` and
the exact reason. A `dry_run` + `correction` run previews the result.

### Never overwrites or deletes published content

This is a hard invariant, true under every failure mode, not just the
common ones:

- The script only ever targets one path:
  `src/content/news/eu-oversize/eu-oversize-weekly-<next ISO week>.md`.
  It never opens, modifies, or deletes any other file.
- Before doing any work, it checks whether that exact path already
  exists. If it does - meaning this week's article was already published,
  whether by a previous run or a manual commit - it aborts immediately
  (exit 0, logged clearly) without touching it. It never overwrites an
  existing article, so accidentally running the publish step twice in one
  week cannot silently replace or duplicate-cost-regenerate that week's
  article. The only exception is an explicit manual correction run (see
  "Correction of a published edition"), which replaces the file only after
  the regenerated edition has passed every check and the build.
- On any failure *after* the file is written (build failure), only that
  same just-written file is deleted - never any other file.
- `--dry-run` never writes to the real target path at all, not even
  transiently: it writes to a separate, uniquely-named throwaway file
  (`_dry-run-<slug>-<timestamp>.md`, gitignored as a safety net) purely so
  `npm run build` can validate it, then deletes that throwaway file
  unconditionally before exiting - success or failure. This was
  specifically designed so that even running `--dry-run` in a week where
  the real article already exists cannot touch it (it aborts at the same
  existence check above, before ever writing anything).

### Dry run mode

`npm run oversize:publish -- --dry-run` (or the `dry_run` input on the
`publish-weekly-oversize.yml` manual trigger) runs the entire real
pipeline - final data refresh (done by the workflow's separate monitor
step), source re-verification, and, if `ANTHROPIC_API_KEY` is set, a real
Claude call (dry run does **not** imply `--mock` - use both flags
together, `--dry-run --mock`, if you want a completely free test) -
through quality gate and `astro build`, prints the full article that
*would* have been published, then discards it. Nothing is written to a
real content path, nothing is committed, nothing is pushed.

This is the recommended way to test a real Claude call end-to-end before
trusting the Friday automation: `--mock` proves the pipeline's own logic
works, but only a real API call proves the model's actual JSON response
matches what `scripts/lib/article-writer.mjs` expects the schema to be.

## GitHub Secrets

| Secret | Required for | Why |
|---|---|---|
| `PERPLEXITY_API_KEY` | `daily-oversize-monitor.yml`, `publish-weekly-oversize.yml` | Perplexity Search API discovery in the monitor and the final data refresh. |
| `ANTHROPIC_API_KEY` | `daily-oversize-monitor.yml`, `publish-weekly-oversize.yml`, social workflows | Claude classification of Search leads, writing the edition, the final review and social copy. |
| `DAJC_WEEKLY_PR_TOKEN` (optional) | `publish-weekly-oversize.yml` | Owner fine-grained token for this repository only: *Contents: read-only*, *Pull requests: read and write*. Opens the edition PR so its CI runs without workflow approval and the Friday edition is released unattended. See [MAIN_PROTECTION.md](MAIN_PROTECTION.md). |

Optional repository variables: `CLAUDE_CLASSIFIER_MODEL` (default
`claude-haiku-5-5`), `CLAUDE_REVIEW_MODEL` (default `claude-sonnet-5-5`) and
`DAJC_WEEKLY_AUTO_MERGE=false` (switches off the autonomous Friday release:
since 24 October 2026 a Claude-approved final edition is merged by the
workflow after required CI and goes public at Friday 13:00 Europe/Prague). `OPENAI_API_KEY` is no
longer used and can be deleted.

Set it under repository Settings -> Secrets and variables -> Actions ->
New repository secret.

No other secrets are needed: the site deploys via the existing Vercel
GitHub integration (deploys automatically on push to `main`), which is
unrelated to these workflows and is not configured here.

GitHub Actions must be allowed to create PRs in repository settings. The
weekly workflows use the standard job token, and `DAJC_WEEKLY_PR_TOKEN` only
to open the edition PR; there is no main bypass. See
[MAIN_PROTECTION.md](MAIN_PROTECTION.md) before enabling main protection.

### Run the workflows manually

```bash
gh workflow run daily-oversize-monitor.yml
gh workflow run publish-weekly-oversize.yml                       # prepare reviewed publication PR
gh workflow run publish-weekly-oversize.yml -f dry_run=true        # safe test, no commit
```

Or from the GitHub UI: Actions tab -> select the workflow -> "Run
workflow" (the `dry_run` checkbox is there for `publish-weekly-oversize.yml`).
A manual real run prepares the same reviewed PR as Thursday: after approval
and merge before Friday 13:00 Europe/Prague, the article stays hidden until
then; a later merge makes it public on deploy. Only the PR/data persistence step is gated on
`dry_run`.

**Recommended first real test**: run with `dry_run=true` and a real
`PERPLEXITY_API_KEY` and `ANTHROPIC_API_KEY` configured. This exercises the
entire pipeline - including the actual Claude response - without any risk of committing or publishing
anything (see "Dry run mode" above).

## Local development / testing

```bash
npm install
npm run oversize:monitor                        # fetch sources, update data/oversize
npm run oversize:publish -- --mock               # free: generate+build without calling Claude, discard nothing written to disk unless it's dry
npm run oversize:publish -- --dry-run --mock     # free: same, but also discard the result (nothing left on disk)
npm run oversize:publish -- --dry-run            # real Claude call, still discards the result - see "Dry run mode" above
npm run oversize:publish                          # real publish - requires ANTHROPIC_API_KEY in .env.local
npm run dev                                        # http://localhost:4321
```

`--mock` (or `OVERSIZE_MOCK=1`) replaces the Claude call with a
deterministic local generator (`scripts/lib/mock-generator.mjs`) that
builds a valid article directly from the verified candidates - useful for
testing the whole pipeline (selection, verification, quality gate, build)
for free before spending real API credits. A mock-generated article still
gets written to `src/content/news/eu-oversize/` and still triggers a real
build check, so **delete it (or leave `status: draft`)** before treating
it as real content - it says "(MOCK)" in the title as a reminder.

## Creating a DAJC Platform Update

Platform Updates are **not** automated (see the brief: publish only
manually-curated updates, never a raw commit log). To publish one:

1. Copy `src/content/news/platform/example-template.md` to a new file,
   e.g. `august-2026.md`.
2. Fill in the frontmatter (`title`, `description`, `slug`,
   `publishedAt`, etc.) and the body sections: What's new / Why it
   matters / Who it affects / What changes in the workflow / What's next.
3. Write for someone outside the dev team - translate technical changes
   into product/workflow meaning, don't restate commit messages.
4. Do **not** include: internal secrets, security details, internal
   architecture, unreleased roadmap, experimental/unshipped features,
   internal codenames, bugfix-only commits without public significance,
   or unannounced partnerships.
5. Set `status: published` and commit.

If/when a semi-automated flow is wanted later, the suggested model from
the brief is a `public-update` marker on qualifying commits/PRs, which a
future script could collect into a draft Platform Update for a human to
edit and publish - nothing like that exists yet, this is manual-only by
design for now.

## How to turn automation off

- **Stop daily monitoring**: disable `daily-oversize-monitor.yml` from
  the Actions tab ("..." -> Disable workflow), or delete/rename the file.
  `data/oversize` simply stops updating; nothing on the live site breaks.
- **Stop Friday publication**: disable `publish-weekly-oversize.yml` the
  same way. Already-published articles are unaffected either way - both
  workflows only ever add new files, they never modify or delete
  previously published articles.
- **Pause without disabling**: removing/rotating the `PERPLEXITY_API_KEY`
  or `ANTHROPIC_API_KEY` secret does not pause this quietly - a missing key
  fails the "Pre-flight - check Perplexity and Claude API credentials" step
  (non-zero exit, red run) before any data refresh or paid API usage
  happens, and `generate-weekly-article.mjs` has the same check as a second
  line of defense for direct/local invocations (`checkClaudeKeyPreflight`
  in `scripts/lib/preflight.mjs`). This is
  intentional: a missing key is a configuration error, not a normal
  "nothing to publish this week" outcome, and must not look like one - see
  "Incident: the first live run" below. If you want to pause without a
  failing red run every Friday, disable the workflow instead (previous
  bullet). An invalid/revoked (as opposed to missing) key still fails
  inside the API call itself, is caught, and exits 1 without writing
  anything.

## Incident: the first live run (2026-08-21)

The first scheduled run committed
`content: publish EU Oversize Weekly 2026-W34` with no article - the diff
only contained the routine `data/oversize` refresh. Root cause:
`OPENAI_API_KEY` had never been added as a repository secret, so
`generate-weekly-article.mjs` hit its (then silent, exit-0) abort branch
after writing fresh findings but before generating anything, and the old
commit step staged+committed `data/oversize` and
`src/content/news/eu-oversize` together under one "publish" message
regardless of which one, if either, had actually changed.

Fixed by:
- A missing key on a real run is now a hard failure (exit 1), checked as
  a preflight both in the workflow (before checkout) and in the script
  itself - see the bullet above.
- The commit step now runs `scripts/publish-gate-commit.mjs`, which uses
  `decidePublishCommit` (`scripts/lib/publish-gate.mjs`, unit tested in
  `scripts/lib/__tests__/publish-gate.test.mjs`) as an explicit gate: only
  a real new file under `src/content/news/eu-oversize` produces a
  `content: publish EU Oversize Weekly <week>` commit. A data-only
  refresh, if it commits at all, uses
  `data: refresh oversize findings (no article published this run)` -
  never the word "publish".

## Incident: the first published W35 article (2026-08-21)

The first article the pipeline actually published -
`eu-oversize-weekly-2026-w35.md`, covering 24-30 August 2026 - passed the
(then-existing) quality gate but was editorially unacceptable: a one-off
"lorry got stuck" incident near Hildesheim was reported as an ongoing road
closure; a routine procurement/tender notice for Murrashi Bridge
rehabilitation works in Albania was reported as an active bridge
restriction; a Monaco item valid only 21-23 August (before the 24-30 August
target week even starts) was included; every development was rendered
twice (once under "Main developments", again under "Driving bans next
week"/"Infrastructure watch"); and the article covered only 3 low-value
items instead of the 8-12 substantive, driving-ban-prioritized reports this
briefing exists to provide.

Separately, the commit that published it was labeled
`content: publish EU Oversize Weekly 2026-W34` even though the article
itself targets W35 - `scripts/publish-gate-commit.mjs` computed the commit
message's week from `isoWeekLabel(new Date())` (the *data-collection*
week), independently of, and one week behind, the week
`generate-weekly-article.mjs` actually built the article for.

Fixed by:
- The relevance filter (`relevance-filter.mjs`) now rejects one-off
  incidents, procurement notices, and unconfirmed planned works, checked
  independently at both ingestion and weekly verification (see "Relevance
  filtering" above).
- `date-validation.mjs` deterministically rejects any development whose
  `validTo` is before the target week or `validFrom` is after it,
  independent of what the model does (see "Quality gate" above).
- `render-article.mjs` renders each development in exactly one of three
  mutually exclusive categories (see "Duplicate rendering" above).
- The quality gate now requires 8-12 distinct reports, at least one driving
  ban, no duplicate source/title, and a meaningful `recommendedAction` for
  every report (see "Quality gate" above).
- The maintained official driving-ban calendar layer
  (`config/driving-ban-calendars`) guaranteed driving-ban coverage every
  week regardless of RSS activity - the corrected W35 article's 10 reports
  were generated from this layer. (Superseded: since the W41 incident below,
  general driving bans are out of Weekly scope and the calendar is not a
  Weekly source; the count rules above were replaced by QUALITY > COUNT.)
- `scripts/publish-gate-commit.mjs` no longer computes its own week - it
  derives the commit message's week from the actual newly-added article's
  filename (`extractArticleWeekFromStatus`, `scripts/lib/publish-gate.mjs`),
  failing loudly on an invalid or ambiguous filename instead of guessing.
  See `scripts/lib/__tests__/publish-gate.test.mjs` for the regression test
  (findings collected in W34, article targets W35, commit message reads
  `content: publish EU Oversize Weekly 2026-W35`).

## Incident: the W41 edition (2026-10-01)

The W41 edition (5-11 October 2026) was published with 20 lead reports and
10 Rest-of-Europe items, most of them filler: battery-powered wheel loaders
in Norwegian tunnel works (twice), a new pedestrian/cycle tunnel in Estonia,
a Monaco government press conference, the Luxembourg roads administration
homepage, the Guernsey roadworks map, a 2023 tunnel price list, project
pages, a Swiss announcement from 6 May 2026 rendered as raw German text,
the same Swiss escort consultation three times (and for the fourth week
running), and a Rest-of-Europe heading that printed the internal counting
rule. The production log (run 36847570925) shows the mechanism:

- The model itself selected 10-11 leads and **0** Rest-of-Europe items.
- The quality gate demanded at least 20 leads, 10 Rest-of-Europe items and
  6 countries, so two "lead repair" calls asked the model for more leads
  "to reach the 20-report minimum", two "Rest-of-Europe repair" calls asked
  for "at least 6 additional jurisdictions and 10 additional reports", and
  `run-weekly-publisher.mjs` re-ran the whole generation until attempt 3
  finally padded its way to 20 + 10.
- "Verified" only meant reachable and matching broad regexes: findings had
  no publication date at all, each ISO week's findings file started empty so
  every evergreen page was "new" again on Monday, unknown dates passed date
  validation, and the domain gate counted the publishing authority's name
  ("... Roads Administration") as transport context.
- The critical floor treated "first discovered this week" as fresh, flagged
  the May 2026 announcement as required news and injected it as raw text.

Fixed by: removing every minimum, repair/supplement loop, tier rebalancing
and the retry runner (QUALITY > COUNT, maximums 30 / 15 kept); recording the
source publication date and cross-week discovery history in the monitor;
the deterministic eligibility rules in `scripts/lib/weekly-eligibility.mjs`
(publication-date freshness, heavy-transport scope without the source name,
no generic/landing/project pages, no police incident reports, no repetition
of earlier editions), applied before verification, to every model item and
in the quality gate; critical coverage based on publication date and written
by the model instead of injected; removing the Driving Bans calendar import;
removing the runtime source-patching workflow step; and the regression suite
`scripts/lib/__tests__/weekly-eligibility.test.mjs`, which asserts that none
of the 30 original W41 items can be published again.

## Troubleshooting

**"no feed reachable - skipped" for a source I expect to work.** The
script only tries `feedUrl` (if set in the registry) plus generic
`<url>/feed`, `<url>/feed/`, `<url>/rss` guesses. Many sites' real feed
lives elsewhere or doesn't exist at all (HTML-only). Find the real feed
URL manually and add it as `feedUrl` in `config/oversize-sources/index.mjs`.

**A source produces 0 items even though it clearly published news this
week.** Almost certainly the relevance filter (see "Relevance filtering"
above) - check `GENERAL_TRANSPORT_CONTEXT` / `EXCLUSION_PATTERNS` in
`scripts/lib/fetch-source.mjs` against the actual item text. This is
intentional for police/general-news aggregators; it may be too strict for
a genuinely oversize-transport-focused source you just added - loosen it
for that case rather than globally.

**The Friday run published nothing and I don't know why.** Check the
Action's log for `generate-weekly-article.mjs`'s output - every abort
path logs its specific reason (no findings / nothing pre-selected /
nothing verified / nothing survived cross-validation) before exiting 0.

**I want findings to expire even without an explicit `validTo`.**
Not implemented yet on purpose - `markExpired()` only expires findings
with a passed `validTo` date; absence from one day's crawl isn't proof a
restriction ended (a source could just be temporarily unreachable). A
"missing from N consecutive daily runs -> expire" rule would be a
reasonable future addition to `scripts/lib/findings.mjs` if this becomes
a real problem.

**`superseded` status.** Reserved in the schema/types but nothing sets it
automatically yet - would need a way to detect "finding B fully replaces
finding A" (e.g. via the AI editorial pass), which isn't implemented.
Currently a human editing `data/oversize/<week>/findings.json` by hand is
the only way to set it.

**I changed `src/content.config.ts`'s schema.** Update
`scripts/lib/article-schema.mjs` (`articleFrontmatterSchema`) to match -
it's a deliberate plain-Node duplicate (see the comment at the top of
that file for why) and the quality gate will otherwise validate against a
stale shape.


## Shared geographic scope (22 October 2026)

`config/europe-coverage.mjs` is the single authority for the 50 approved monitoring
jurisdictions. Search groups partition it exactly once; country labels in search
and synthesis prompts are derived from it. Regional sources (e.g. Madeira) use
the parent country plus a `region`, never an independent monitoring identity.
Untracked dependencies and overseas sources have no parent-country fallback.

Automation data loading, findings storage, candidate selection and generated-item
validation enforce the same boundary, including old `automation/oversize-data`
commits. The original Git commits remain historical evidence. The data branch is
not changed by this development PR. On an approved rollout the next ordinary
monitoring run persists the normalized data; no untracked item can reach an AI
candidate request in the meantime. Production schedules still run main until
an approved merge. Do not run an old main monitor after migrating production data.

KZ/RU/TR discovery prompts are restricted to European and connecting international
road-freight corridors. A discovered item needs a `corridorEvidence` object with
`corridor`, `excerpt`, `sourceUrl` matching the finding, and `reviewedBy` before
it can enter the active findings store or weekly output. Unassigned candidates
are emitted as `[scope-review]` diagnostics, not country-wide rules or NO_BAN.
This is a geographic review, separate from legal/source-law verification.

The official-source registry shrinks from 84 to 56 endpoints. The existing 19
web-search groups remain (two focuses per group): this change does not claim a
proportional reduction in the number of model calls. It removes excluded source
fetches and narrows the search/candidate scope without dropping monitored countries.

Run `npm run lint:geographic-coverage` before activation. The migration and rollback
procedures are in `docs/GEOGRAPHIC_COVERAGE_MIGRATION.md`.

## Operational implementation: Sonar → Claude → Buffer (23 October 2026)

> **Superseded on 24 October 2026.** OpenAI and the Perplexity Sonar path were
> removed; see "Current production path: Search API → Claude" below. The
> Sonar and OpenAI statements in this section and in "Safe transition into
> production" are kept as history only.

The existing daily European source research and Weekly generator use the Perplexity Sonar OpenAI-compatible Chat Completions API. The existing retrieved-page checks, monitored evidence, deterministic source validation and content quality gates remain active. Required production key: PERPLEXITY_API_KEY. Perplexity model is sonar-pro by default; source and writer models can be set through PERPLEXITY_SEARCH_MODEL / PERPLEXITY_WRITER_MODEL.

scripts/claude-weekly-review.mjs reviews the exact markdown against source excerpts and refuses the edition if factual support is lacking. It binds approval to the article SHA-256 before scripts/publish-gate-commit.mjs may request ordinary protected CI-gated auto-merge. Required key: ANTHROPIC_API_KEY. Claude model defaults to claude-sonnet-5-5 (CLAUDE_REVIEW_MODEL). No automatic code merges.

The existing X and LinkedIn publishing workflows remain unchanged in purpose: only a confirmed publicly accessible article may be posted. scripts/lib/claude-social-copy.mjs creates channel-specific English copy, which is validated for exact URL, length and nonempty content and persisted in the pre-send ledger. Buffer GraphQL is the default outbound backend, but an OAuth-connected DAJC X account and DAJC company LinkedIn page, BUFFER_API_KEY and channel IDs must be configured and DAJC_X_ENABLED / DAJC_LINKEDIN_ENABLED explicitly set before activation. Ambiguous send results are not retried without reconciliation.

No separate n8n/Zapier social app or alternative news pipeline is created. The full chain is fail-closed without configured API keys, approved spend, supported models and connected channels.

### Safe transition into production

Shipping this code to the production `main` branch does **not** switch off the existing successful OpenAI-based pipeline. The repository variable `DAJC_SONAR_ENABLED` must be explicitly set to `true` **only after** the following are confirmed: funded Perplexity API access, funded Anthropic API access, successful Sonar structured-response smoke test, successful Claude source-check smoke test, configured GitHub auto-merge and approved API spending limits. With this variable unset or not equal to `true`, the daily monitor and Friday writer continue to use the existing `OPENAI_API_KEY`, the ordinary reviewed PR, and no Claude auto-merge. No new unapproved production spending is incurred by merely merging the code.

X/LinkedIn publication activation is independent: Buffer channels and keys have to exist. Since 24 October 2026 (owner decision) both channels publish through Buffer unless DAJC_X_ENABLED / DAJC_LINKEDIN_ENABLED is set to false. A connected but not authorized personal profile must never be used.

Do not turn off existing `OPENAI_API_KEY` until a paid Sonar/Claude end-to-end rehearsal proves the new pathway works. If the new provider fails after activation, disable `DAJC_SONAR_ENABLED` to return to the reviewed legacy editor (do not silently fallback inside one failed run).
### Independent social activation

Shipping the Sonar/Claude integration does **not** change existing company social-posting behavior. `DAJC_CLAUDE_SOCIAL_ENABLED=true` enables Claude-specific editing of X and LinkedIn copy, only after `ANTHROPIC_API_KEY` is configured, a paid smoke test passes and a spend limit has been approved. Without this flag, the original deterministic social drafts are used. Buffer is selected separately per channel: `DAJC_X_BACKEND=buffer` and `DAJC_LINKEDIN_BACKEND=buffer` only after the corresponding Buffer channel IDs, `BUFFER_API_KEY`, identity checks and explicit `DAJC_X_ENABLED` / `DAJC_LINKEDIN_ENABLED` flags have been verified. Missing any required provider identity keeps posting disabled or blocked; no fallback to personal profiles.


## Current production path: Search API → Claude (24 October 2026)

The tested Perplexity endpoint is POST https://api.perplexity.ai/search, not Sonar Chat Completions (HTTP 403 in isolated tests). The web-search adapter retrieves URL leads, Claude classifies them into the canonical finding schema, and each classified URL must match a returned Search URL. Every URL is then opened and verified by verifySearchItem. Existing eligibility, scope, freshness and official-first rules apply. Claude writes only from verified findings using the existing article schema. Independent Claude final review and protected GitHub CI remain mandatory.

This is the only research and writing path; there are no provider flags. OpenAI and Perplexity Sonar were removed on 24 October 2026 (owner decision, lowest cost), after the 24 October Search → Claude run had prepared an edition end to end. Both PERPLEXITY_API_KEY and ANTHROPIC_API_KEY are required. The classifier runs on Claude Haiku at low effort (CLAUDE_CLASSIFIER_MODEL). Any failed API or unsupported claim blocks release. The autonomous release is on unless DAJC_WEEKLY_AUTO_MERGE=false, and unattended only with DAJC_WEEKLY_PR_TOKEN.

Single-source rule: all news articles live only at https://www.dajc.eu/news/. DAJC.cz contains a Czech navigation link to the English archive, not duplicate articles or a second publisher. English social teasers link only to the actual public DAJC.eu article. Any Czech teaser must disclose that the full article is in English and link to DAJC.eu. No Czech article translation or second news archive is authorized.

## Temporary LinkedIn personal channel (24 October 2026)

Owner explicitly approved posting DAJC news teasers on their connected personal LinkedIn profile until the DAJC company page is available in Buffer. This is a temporary exception to the earlier company-only rule. The LinkedIn GitHub workflow uses only the specifically verified Buffer personal channel `6adc3c32778b240e2fa9f0bc` and `DAJC_LINKEDIN_TARGET=personal`; all other personal profiles fail closed. Publishing is on by owner decision (24 October 2026); `DAJC_LINKEDIN_ENABLED=false` switches it off. Posts are factual, Claude-adapted teasers pointing to the full publicly verified English article on DAJC.eu. The same anti-duplicate ledger and live-article check remain. Switch to the company page only after verifying its distinct Buffer channel and updating the explicit target policy; never silently switch identities.

Approved interrupted releases resume from the pinned PR head without a new research or writing call. The resume path reads PR git objects as data and runs only reviewed main code. Before CI accepts an article, and before resume/public verification, its full independent review must match the immutable `weekly-approval-<run>-<attempt>` artifact from the main publishing workflow. A PR-local JSON assertion alone cannot authorize publication.

A rejected audit PR never represents a prepared publication and imposes no time-only lock on genuine new evidence. The semantic source fingerprint, not an elapsed-hours timer, decides whether another paid preparation is allowed. Summaries are rebuilt from retained report titles, including when a different story from the same country was removed. Operational alerts retain bounded run history, editorial reasons and exact failed steps.
