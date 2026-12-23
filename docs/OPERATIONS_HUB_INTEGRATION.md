# DAJC Operations Hub ↔ DAJC.eu – integration contract (Driving Bans, EU Oversize Weekly)

Platí od 8. 12. 2026. Producentem je DAJC.eu (tento repozitář). Konzumentem je
existující DAJC Operations Hub (`vratadajcm-png/dajc-operations-hub`). Nový Hub nevzniká.

## 1. Endpoint (producent – hotovo v dajc-eu)

`GET https://www.dajc.eu/api/operations-status.json`

- Počítá se při každém požadavku (`prerender = false`).
- Nekešuje se: `Cache-Control: no-store` i `Vercel-CDN-Cache-Control: no-store`.
- Čte stejná data jako veřejné stránky:
  - `data/driving-bans/canonical.json`,
  - kolekce `eu-oversize`,
  - `config/operations-owner-decisions.json`.
- Nic nestahuje z právních zdrojů a nic nezapisuje.

Kód:

- `src/lib/operations-status.mjs`
- `src/pages/api/operations-status.json.ts`
- test `src/lib/site/operations-status.test.ts`

### Schéma `dajc-eu.operations-status/1`

```jsonc
{
  "schema": "dajc-eu.operations-status/1",
  "generated_at": "ISO-8601",
  "legal_review_performed": false,
  "driving_bans": {
    "dataset_version": "2026-12-08.r10-jan-feb-2027.geo50",
    "state": "COMPLETE | PARTIAL | UNVERIFIED | STALE",       // STALE = brána FAIL
    "gate": { "result": "PASS | WARN | FAIL", "reasons": [], "warnings": [] },
    "current_month": { "month": "2026-12", "state": "…", "counts": {…}, "verified": [], "partial": [],
                       "awaiting_official_publication": [], "stale": [], "review_due": [] },
    "next_month":    { …stejně…, "days_until_start": 24 },
    "following_month": { …stejně…, "days_until_boundary": 24, "review_required_now": false },
                                                                // od 1. dne příštího měsíce už v horizontu
    "verified_jurisdictions": ["CH", "CZ", …],                  // coverage_complete na operačním horizontu
    "verified_through": { "CZ": "2027-02-28", … },              // ověřené období každé ověřené jurisdikce
    "verified_rules": 0,                                        // ACTIVE + PRIMARY_VERIFIED pravidla
    "upcoming_verified_events": 0,
    "unknown_jurisdictions": [], "source_unavailable": [],
    "data_age": { "oldest_jurisdiction_check": "ISO", "oldest_check_age_days": 5.2, "max_age_days": 8,
                  "last_full_registry_sweep": { "review_id": "…", "reviewed_at": "ISO", "result": "PARTIAL" } },
    "last_recorded_review": { "review_id": "…", "kind": "…", "reviewed_at": "ISO" },  // poslední úspěšně zapsaná kontrola
    "outlook_metric": [{ "month": "2027-03", "verified": 0, "partial": 2, "awaiting_official_publication": 6, "unverified": 42 }],
    "operational_coverage": {
      "geographic_coverage": { "tracked": 50, "corridor_only": ["KZ", "RU", "TR"] },
      "category_coverage": {},
      "primary_source_availability": {},
      "secondary_verified_findings": { "limit": 35, "batches": [] },
      "unavailable_sources": { "limit": 35, "batches": [] },
      "partial_reasons": { "limit": 35, "batches": [] },
      "operational_state": "PARTIAL",
      "complete": false
    }
  },
  "weekly": {
    // poslední slot, který už nastal; chybějící vydání zůstává OVERDUE, dokud nevyjde
    "latest_due_edition": { "edition": "2026-W50", "publish_at": "ISO", "state": "PUBLISHED | OVERDUE | PREPARED_NOT_YET_PUBLIC",
                            "url": "…", "published_at": "ISO", "late_minutes": 1726 },
    // nejbližší budoucí slot (pátek 13:00 Europe/Prague)
    "next_edition":       { "edition": "2026-W51", "publish_at": "2026-12-11T12:00:00.000Z",
                            "state": "SCHEDULED | PREPARED_NOT_YET_PUBLIC", "url": null, "published_at": null, "late_minutes": null },
    "last_published": { "edition": "2026-W50", "url": "…", "published_at": "ISO", "age_days": 2.7 },
    "block": { "state": "NOT_OBSERVABLE_FROM_SITE", "source": "GitHub issue \"[Weekly BLOCKED] 2026-W51\"" }
  },
  "pending_owner_decisions": { "as_of": "2026-12-08", "items": [{ "id": "…", "title": "…", "url": "…", "deadline": "…" }] }
}
```

### Mapování požadovaných stavů Hubu

| Požadavek | Pole |
|---|---|
| vydané vydání Weekly | `weekly.last_published`, `weekly.latest_due_edition.state/published_at/late_minutes`, `weekly.next_edition` |
| stav blokace a důvod | `weekly.block` → Hub čte otevřenou issue „[Weekly BLOCKED] <edition>“ a její běh (už to umí). Web blokaci vidět nemůže. |
| ověřené jurisdikce | `driving_bans.verified_jurisdictions`, `current_month.verified`, `next_month.verified` |
| ověřené zákazy | `verified_rules`, `upcoming_verified_events` |
| ověřené období | `verified_through` (pro každou jurisdikci), `current_month`, `next_month`, `following_month` (musí být zkontrolovaný před začátkem příštího měsíce); výhled jen `outlook_metric` |
| stáří dat | `data_age.oldest_check_age_days`, `data_age.last_full_registry_sweep` |
| poslední úspěšná kontrola | `last_recorded_review` (nejnovější záznam `review_log`, nikdy z budoucnosti) |
| čekající rozhodnutí vlastníka | `pending_owner_decisions` (s `as_of`) |
| geografické pokrytí, kategorie, dostupnost zdrojů, PARTIAL důvody | `driving_bans.operational_coverage` (dávky po 35 záznamech) |

Pravidla pro zobrazení:

- `PARTIAL` je poctivý stav, ne chyba.
- `STALE` nebo `gate.result = FAIL` je incident.
- `UNKNOWN` a `UNVERIFIED` Hub nikdy nesmí zobrazit jako „bez zákazu“.

## 2. Změny potřebné v Hubu (konzument – mimo dajc-eu)

Tato session má zápis jen do `dajc-eu`. Změny v `dajc-operations-hub` proto zůstávají
jako přesná specifikace pro PR v tom repozitáři:

1. **`server/public-sources.mjs` → `checkRegistry`:** místo čtení
   `raw.githubusercontent.com/.../canonical.json` a `europe-coverage.mjs` číst
   `operations-status.json`. Podmínku „okno pokrývá celý rok“
   (`window.to >= annualCutoff`) odstranit. Model se změnil: `window.to` je konec
   ověřeného období (r10: 2027-02-28) a 12měsíční výhled je jen metrika. Se starou
   podmínkou by Hub hlásil „přesahuje dostupné deklarované okno“ trvale.

   Stav nálezu:
   - `blocked = gate.result === 'FAIL'`,
   - `outcome = driving_bans.state`,
   - detail z `current_month`, `next_month` a `following_month`.

   Počty `checked` a `complete` z `jurisdiction_reviews` nahradit
   `verified_jurisdictions.length` a `current_month.counts`.
2. **`checkWeekly`, podmínka `hasPublicStructure`:** nevyžadovat
   `evidence.rest > 0`. Vydání se zprávami z jediné země nemá sekci „Rest of Europe“
   (W50: jen Srbsko). Hub by takové vydání vždy označil jako blokované. Postačí
   `lead > 0 && sources > 0 && linked`.
3. **`editionForFriday` a čas kontroly:** od 11. 12. 2026 vychází Weekly v pátek ve
   13:00 Europe/Prague (dříve 12:00). Stránky `/news` mají `s-maxage=60` +
   `stale-while-revalidate=60`, takže až 120 s po vydání může CDN vracet starou
   verzi.
   - Kontrolu dostupnosti plánovat nejdříve ve 13:05.
   - Pro stav použít `weekly.latest_due_edition.state` z tohoto endpointu, který se
     nekešuje.
   - `due` v Hubu počítat ze `weekly.latest_due_edition.publish_at` a `weekly.next_edition.publish_at`, ne z vlastního
     odhadu.
4. **`ops/run-public-check.mjs`:** `endpoint = 'https://hub.example.invalid/api/sync'` je
   zástupná adresa. Synchronizace tak nemůže nic doručit. Skutečnou URL nasazeného
   Hubu a jeho tajný klíč musí doplnit vlastník Hubu. Z tohoto repozitáře to nejde.

## 3. Zbývající blokace

- Body 1–4 vyžadují zápis do `dajc-operations-hub` a bod 4 také skutečnou adresu
  nasazení Hubu. Producent je hotový a otestovaný.
- Endpoint bude veřejně dostupný až po sloučení PR #165 a nasazení.
