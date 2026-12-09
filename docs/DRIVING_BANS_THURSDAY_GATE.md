# Driving Bans – čtvrteční brána, zámek zapisovatele a souběžné zápisy

Platí od r10 (8. 12. 2026). Kód:

- `src/lib/driving-bans/thursday-gate.mjs`
- `src/lib/driving-bans/registry-guard.mjs`
- `scripts/driving-bans-registry-guard.mjs`
- `scripts/driving-bans-writer-lock.mjs`

## 1. Brána: aktuální a příští měsíc odděleně, následující měsíc před hranicí

Výstup je `npm run driving-bans:audit -- --mode full --max-sweep-age-days 8 --schedule '17 9 * * 4'`.
Ten zapíše `artifacts/driving-bans/gate.json` a `gate.md`, shrnutí `summary.gate`
a souhrn kroku v GitHub Actions.

Měsíc dostane jeden stav pro celý registr (50 jurisdikcí):

| Stav | Význam |
|---|---|
| `COMPLETE` | všech 50 jurisdikcí je pro měsíc VERIFIED |
| `PARTIAL` | aspoň jedna je VERIFIED, PARTIAL nebo AWAITING_OFFICIAL_PUBLICATION |
| `UNVERIFIED` | žádná ověřená data |
| `STALE` | jurisdikce, za kterou DAJC pro měsíc něco tvrdí (ověřené pravidlo s právní platností v měsíci, jurisdikce PRIMARY_VERIFIED nebo ověřený NO_BAN), nemá měsíc zkontrolovaný (`reviewed_through`) a měsíc nečeká na úřední předpis |

Pro každý měsíc jsou v gate.json i seznamy jurisdikcí podle stavu, počet událostí
a známé mezery (`coverage_failures`).

Proč tři měsíce: jurisdikce je veřejně ověřená, jen když její zkontrolované období
pokrývá operační horizont, tedy dnešek až konec příštího měsíce. Příští měsíc je
proto nutný vždy. Prvního dne příštího měsíce horizont sahá už o měsíc dál. Ten
následující měsíc (`following_month`) proto musí být zkontrolovaný před hranicí,
jinak všechny dotčené jurisdikce 1. dne spadnou do UNVERIFIED. Ověřené události
zůstávají zveřejněné.

Výsledek:

- **FAIL** (exit 3), když platí aspoň jedno z:
  1. nejdéle nekontrolovaná jurisdikce má `last_checked` starší než 8 dní, nebo
     kontrola není známa k času běhu;
  2. aktuální měsíc je `STALE`;
  3. příští měsíc je `STALE` (je uvnitř veřejného horizontu, takže jde o výpadek už teď);
  4. následující měsíc je `STALE` a příští měsíc začíná do 7 dní (poslední čtvrtek
     před hranicí, `--boundary-due-days`).
- **WARN** (anotace `::warning`): následující měsíc ještě není zkontrolovaný a příští
  měsíc začíná do 14 dní (`review_due`, `--boundary-warn-days`).
- **PASS**: jinak. `PARTIAL` sám bránu neshodí. Je to poctivý stav se zapsanými
  mezerami.

12měsíční výhled je v `outlook_metric` jen jako metrika. Pozdější měsíce často
čekají na roční předpisy (FR, IT, ES, BG, GR), takže z výhledu nikdy neplyne
podmínka brány ani NO_BAN.

Jurisdikce, jejíž jediná ověřená pravidla právně skončila, se do brány nepočítá, protože za ni nic nezveřejňujeme. Například ME: sezónní pravidla skončila na podzim 2026.

Na současných datech (r10) to vychází takto:

- 10., 17., 24. a 31. 12. 2026 a 7. a 14. 1. 2027: PASS, pokud proběhne čtvrteční kontrola.
- 21. 1. 2027: WARN, protože březen ještě není zkontrolovaný a 1. 2. ho horizont zahrne.
- 28. 1. 2027: FAIL, pokud březen do té doby nebude zkontrolovaný. Bez kontroly by
  1. 2. 2027 všech 9 ověřených jurisdikcí (CH, CZ, HR, HU, LI, LU, PL, SI, SK)
  spadlo do UNVERIFIED.
- 4. 2. 2027 a dál: FAIL (`NEXT_MONTH_NOT_REVIEWED`), dokud březen nebude zkontrolovaný.

Test `a gate that does not fail never lets a verified jurisdiction drop at a month
boundary before the next run` to hlídá na skutečných datech.

## 2. Zpožděný běh

- `--schedule` (z `github.event.schedule`) přepočítá čas běhu na plánovaný slot,
  tj. poslední výskyt cronu před během.
- Období (aktuální a příští měsíc) i pravidlo „jen čtvrtek“ se vyhodnocují pro slot.
- Běh slotu 31. 12. 09:17 UTC, který se spustí až 1. 1. 01:30, proto hodnotí
  prosinec a leden. Nespadne ani na pravidle „Thursday-only“.
- Čerstvost se měří k času skutečného běhu. Kontroly zapsané po běhu se
  nepočítají, takže zpoždění nikdy neudělá data čerstvější.

## 3. Zámek jediného zapisovatele s expirací

`npm run driving-bans:writer-lock -- [--self <číslo PR>] [--ttl-hours 72]`

- Otevřený PR drží zámek, pokud jeho vlastní změny (`main...head`) mění
  `data/driving-bans/canonical.json`.
- **Draft bez commitu déle než 72 h zámek nedrží.** Vypíše se v `expired`
  k úklidu, aby opuštěný draft neblokoval zápis dlouhodobě.
- PR připravený k revizi (ne draft) zámek drží vždy, protože čeká na vlastníka.
- PR, které registr nemění, zámek nedrží nikdy.
- Exit 0 = FREE, 4 = HELD, 1 = kontrola nebyla možná (chovat se jako HELD).

Ověřeno živě 8. 12. 2026:

- `#156` (draft, poslední commit 29. 11.) → `expired`.
- `#164` a `#157` registr nemění.

### Nový text kroku 4a rutin (čtvrteční a denní)

> 4a. Single writer for the registry (owner rule of 2 Nov 2026, lock expiry of 8 Dec 2026). Before editing
> data/driving-bans/canonical.json run `npm run driving-bans:writer-lock` on current main if the script exists;
> otherwise list the open pull requests and check for each whether it changes that file relative to current main
> (git diff --quiet origin/main...<head> -- data/driving-bans/canonical.json; run git fetch --unshallow origin
> first if there is no merge base; a PR that only carries commits already merged into main does not count).
> A draft pull request whose last commit is older than 72 hours does not hold the lock: list it as an abandoned
> registry draft in the report. If the lock is HELD, do not edit canonical.json and do not open a registry PR:
> keep your findings as evidence (URL, authority, retrieval time, SHA-256 where downloaded, finding), name the
> blocking pull request(s) and report DELIVERY_BLOCKED_BY_OPEN_REGISTRY_PR. If the check is not possible (exit 1),
> do not edit canonical.json either. Every registry write bumps dataset_version and appends one review_log entry
> (CI rejects anything else).

## 4. Souběžné zápisy a idempotence (CI, povinná kontrola `application-validate`)

Krok `Driving Bans registry write guard` porovná `canonical.json` PR proti základu.
Každá změna registru musí:

- změnit `dataset_version`;
- přidat aspoň jeden záznam `review_log` s novým `review_id`;
- zachovat všechny dosavadní záznamy `review_log` beze změny a ve stejném pořadí.

Odstranění zdroje vyvolá jen varování (evidenční historie).

Důsledek:

- Dva souběžné registrové PR vždy mění stejný řádek `dataset_version`.
- Po sloučení prvního má druhý textový konflikt.
- Po rebase/merge s `main` musí obsahovat záznamy prvního, jinak `REVIEW_HISTORY_LOST_OR_STALE_BASE`.
  To je optimistická kontrola souběhu: nic se tiše nepřepíše.
- Opakované použití téže revize se odmítne podle `review_id` (`REVIEW_ID_INVALID_OR_DUPLICATE`).
- Migrační skripty revizí navíc ověřují výchozí `dataset_version` a sha256 před změnou
  (r10: `2026-11-29.r9-daily-bg-ro.geo50`, sha `2af4e3f1…`).
