# Driving Bans – operational coverage and two-hour watch

Implementation map, subordinate to [DRIVING_BANS_CANONICAL.md](DRIVING_BANS_CANONICAL.md).
It describes what is **implemented**, not a completed legal review and not a
claim that any jurisdiction is COMPLETE.

## Authorities

- Jurisdictions: only `config/europe-coverage.mjs` (50 codes). No parallel geographic register.
- KZ, RU and TR stay corridor-only: motorways and main roads, including bridges, tunnels and border sections on those roads.
- Legal rules: only `data/driving-bans/canonical.json`.
- The two-hour watch and the coverage matrix never write the registry, never refresh `last_verified` / `last_checked` and never turn UNKNOWN into NO_BAN.

## Why the public month state stays PARTIAL

On 23 December 2026 the Thursday gate is FAIL because the oldest jurisdiction
check is older than 8 days. Current and next month coverage is PARTIAL:
9 jurisdictions are legally complete on the operational horizon, several have
individually verified bans with incomplete scope, and most identities remain
UNKNOWN. That is a legal-review gap. An HTTP 200 from a homepage is not
primary verification of weekend bans, ADR tunnel categories, LEZ rules or
bridge limits.

COMPLETE is refused unless every one of the 50 jurisdictions has
`PRIMARY_VERIFIED` or `NO_BAN_CONFIRMED` for every operational category on
both the current and the next calendar month.

## Categories

`WEEKEND_HOLIDAY_SEASONAL`, `REGIONAL_TEMPORARY`, `WORKS_BRIDGES_TUNNELS_RAMPS`,
`ABNORMAL_OVERWEIGHT`, `DIMENSION_WEIGHT_AXLE`, `ADR_TUNNEL`, `LEZ_ZEZ_EMISSIONS`,
`BORDER_CROSSINGS`, `METEOROLOGICAL`, `POLICE_TECHNICAL_ESCORT`,
`EXCEPTIONAL_EVENTS_INFRA_DAMAGE`.

Legal `SCOPE_CHECKS` still decide calendar publication. The operational
categories additionally track temporary works, infrastructure, emissions,
borders, weather, escorts and incidents. A category without primary evidence
stays `UNVERIFIED` or `SOURCE_UNAVAILABLE`.

## Verification states

`PRIMARY_VERIFIED`, `SECONDARY_VERIFIED`, `UNVERIFIED`, `SOURCE_UNAVAILABLE`,
`NO_BAN_CONFIRMED`, `CONFLICT`.

- A primary official instrument is sufficient on its own.
- One secondary report stays `UNVERIFIED`.
- Two secondary sources that reprint the same notice are not independent.
- An unavailable source is `SOURCE_UNAVAILABLE`, never `NO_BAN_CONFIRMED`.

## Two-hour watch

`.github/workflows/driving-bans-two-hour.yml` runs at minute 11 of every second
hour, every day, including weekends and holidays.

`scripts/driving-bans-two-hour-monitor.mjs` reads the watch plan in
`config/driving-ban-sources/operational-watch.mjs` (canonical PRIMARY sources,
official gazettes, Oversize official notices, provider candidates). It prefers
DATEX II, JSON/XML and RSS when the registered URL is such a feed, otherwise
HTML/PDF through the existing SSRF-safe fetcher. Unavailable primaries keep
the last good hash. Duplicate RSS items are dropped by `jurisdiction|source|id`.

The watch covers the current and the next calendar month in Europe/Prague.
Short-term closures appear as observations for the legal reviewer; they are
not written into the public calendar automatically.

## Interactive map

`GET /api/driving-bans-map.json` publishes each public event with roads,
direction, road number and kilometrage when those fields exist. Coordinates
are included only when a rule or an official structured payload already
carried them, together with `geometry_source` and `accuracy`. Missing
geometry stays `null`.

## Operations Hub

`GET /api/operations-status.json` keeps schema `dajc-eu.operations-status/1`
and adds `driving_bans.operational_coverage` with separate sections:

- geographic coverage
- category coverage
- primary-source availability
- secondary-verified findings
- unavailable sources
- actual PARTIAL reasons

Each list is deduplicated and split into batches of 35 records.

## Commands

```bash
npm run driving-bans:two-hour -- --output artifacts/driving-bans
npx vitest run src/lib/driving-bans/operational-coverage.test.ts
```

## Remaining legal blockers (not repaired by this watch)

These keep legal and operational COMPLETE impossible until a primary review
is recorded through the canonical PR gate:

- 34 jurisdictions remain UNKNOWN / UNVERIFIED for statutory HGV bans, including identities that may have no general weekend ban. Absence of a retrieved page is not NO_BAN.
- RO remains SOURCE_UNAVAILABLE where CNAIR / legislatie.just.ro cannot be retrieved.
- FR, IT, ES, BG, GR and AT Lueg 2027 instruments await official publication where already recorded.
- AT Länder orders, DE Länder low-water exceptions, ES Annex V / regional 2027 texts, GR 2017 network tables, PT ADR and national holiday periods remain open `coverage_failures`.
- LEZ/ZEZ, axle/height networks, ADR tunnel categories, borders, weather and escorts are not yet encoded as primary-reviewed category coverage for any jurisdiction.
- DATEX/NAP feeds that require registration (for example HU Útinform, DE Mobilithek dataset selection) stay ACCESS_PENDING; no paid or registered connector was activated.
- Official hosts that answer 403/503 to automated clients stay ACCESS_BLOCKED; bot protection is not bypassed.
- Austrian RIS web documents are watched through the official OGD mirror when `retrieval_method` records that URL; the blocked RIS web UI is not scraped.

This Cloud Agent environment resolves public hosts to the `198.18.0.0/15` benchmark range. The SSRF-safe fetcher correctly rejects those addresses as non-public. A live watch in that environment therefore records `REJECTED` / `PRIVATE_ADDRESS` and must not be read as source failure or as an open road. GitHub Actions resolves public addresses and uses the same fail-closed fetcher.

A separate HTTPS HEAD sample on 23 December 2026 (curl, one registered primary URL per jurisdiction, not a legal review) reached 34/50 first primaries with HTTP 2xx/3xx. The other 16 answered timeout, TLS failure, HTTP 403 or HTTP 405: AD, BG, BY, IE, IS, KZ, LT, MD, MK, NL, RO, RU, SE, SI, TR, UA. Those results stay SOURCE_UNAVAILABLE or ACCESS_BLOCKED. They are not NO_BAN. Fallback URLs for the same jurisdiction remain on the watch list and are checked independently.
