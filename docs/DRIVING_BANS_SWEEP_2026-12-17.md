# Čtvrteční kontrola zákazů jízd 17. 12. 2026 – pouze důkazy, registr nezměněn

Stav doručení: **DELIVERY_BLOCKED_BY_OPEN_REGISTRY_PR**. `data/driving-bans/canonical.json` nebyl upraven
(pravidlo jediného zapisovatele z 2. 11. 2026, expirace zámku z 8. 12. 2026).
`npm run driving-bans:writer-lock` vrátil v 05:49 UTC stav **HELD**. Zámek drží draft PR #167
(`claude/driving-bans-sweep-2026-12-10`, head `e4c14cd`, poslední commit 2026-12-15T20:30:12Z, stáří 33,3 h < 72 h, není opuštěný).
Žádný opuštěný registrový draft nebyl nalezen. Otevřených PR je 25.

Tento dokument a `data/driving-bans/source-reviews/2026-12-17-thursday/` jsou jen důkazní podklad. Nezvyšují
datum právního ověření, `last_checked`/`last_verified`, `reviewed_through` ani datum poslední úplné kontroly.

- Základ: main `6e071a619d89f5ffd320c6312b7816c56008958d`, dataset `2026-12-08.r10-jan-feb-2027.geo50`,
  SHA-256 snímku před změnou `edc2c086a2ee12965b8f555271f6069f568625e011a4ab1cb0152ebfd397f913` (shodný se základem PR #167).
- `window` 2026-09-01..2027-02-28 se **neposouvá**.
- Horizont `publicationWindow()` (Europe/Prague): 2026-12-17..2027-12-17. Operační horizont: 2026-12-17..2027-01-31.
  Následující měsíc: 2027-02 (je už v `window`). Hranice 1. 1. 2027 nastane za 15 dní, takže brána dnes nevaruje.
- Kontrola zdrojů: **PARTIAL**.
  - 236 opakovaných načtení zdrojů z 10. 12.: 99 se shodným SHA-256, 125 změněných (převážně dynamické portály a tiskové stránky), 12 selhání.
  - 55 nových načtení: RIS OGD, BOE sumario 11.–17. 12., balíky JORF DILA 10.–17. 12., GU SG č. 287–292, MIT, BG, UK.
  - Hluboká delta-kontrola: AT, DE, ES, FR, IT, PT, BE, UK, LI, CH, GR. Ostatní jurisdikce jen srovnáním hashů.

## Výsledek podle jurisdikcí

| Země | Výsledek 17. 12. |
| --- | --- |
| AT | NO_CHANGE. Odpověď RIS OGD na StVO §42 (stav k 17. 12. 2026 i 31. 3. 2027) je bajtově shodná (`c60eb85d…`), stejně jako všech 29 dotazů RIS z 10. 12. (FTRG, IG-L A12, vyhledávání Fahrverbot/Lueg/Brenner/Tauern). Nejnovější BGBl. II v OGD je 365/2026 z 9. 12. Žádné nové nařízení o zákazu jízd. Nařízení Lueg 2027, Fahrverbotskalender 2027 a A10 2027 nevyšla → **AWAITING_PUBLICATION**, ne NO_BAN. V Tirolsku za poslední měsíc žádný nový LGBl. o zákazu jízd. |
| DE | NO_CHANGE. Vyhledávání NeuRIS StVO/FerienreiseV má shodný hash. Text §30(3) StVO (vyjádření 2026-04-01) je znovu přečten a beze změny (>7,5 t, 0–22 h, neděle a svátky). gesetze-im-internet.de nadále hlásí TLS reset. U nízkovodních výjimek BW/RP/NRW se na tiskových stránkách neobjevilo žádné prodloužení po 31. 10. 2026 → UNKNOWN, nejde o zrušení. saarland.de: nečteno, SOURCE_UNAVAILABLE z 10. 12. trvá (403, ochrana proti robotům se neobchází). |
| ES | NO_CHANGE. BOE-A-2026-1255 (HTML i XML), CAT 6095/16758, PV 2625, NA 2147, DGT xlsx „Diciembre-2026_Enero-2027“ a letáček PV 2026 jsou bajtově shodné. BOE sumario 11., 12., 14., 15. a 16. 12. neobsahuje žádné usnesení DGT, CAT, PV ani NA o omezeních 2027. Sumario 17. 12. vrací 404 (zatím nevyšlo). Rok 2027 → **AWAITING_PUBLICATION**. |
| FR | NO_CHANGE. Arrêté 2021 a 2026 a stránka bison-futé „régime général“ jsou shodné. 14 balíků JORF (DILA open data, 10. 12. 11:49 – 17. 12. 01:28) neobsahuje doplňkový výnos o zákazech 2027. Soubor `..._TRM_2027.pdf` na bison-futé vrací 404. Nové je jen „Décret 2026-1170“ o kontrole pracovní doby řidičů, který se zákazů jízd netýká. Lednový obecný režim zůstává podle registru. Doplňkový výnos 2027 → **AWAITING_PUBLICATION**. Légifrance vrací 403. |
| IT | NO_CHANGE pro prosinec (DM 325 GU a kalendář 2026 se shodným hashem). Dekret na rok 2027 nevyšel: GU SG č. 287–292 (10.–16. 12.) neobsahují žádný akt MIT ani text o „circolazione“. Stránka MIT „calendario-2027“ vrací 404. Leden 2027 → **AWAITING_PUBLICATION**. |
| PT | NO_CHANGE (DL 155-A/2026 a Portaria 281/2019 se shodným hashem). imt-ip.pt stále vrací stránku Incapsula. |
| BE | NO_CHANGE. AWV „feestdagen“ PDF a Justel KB 2010 jsou shodné. Wallex AGW o výjimečných přepravách (2026–2027) dnes neodpověděl (spojení selhalo, 2 pokusy) → SOURCE_UNAVAILABLE pro tento běh, nejde o zrušení. Obecný zákaz HGV: UNKNOWN. |
| UK | NO_CHANGE. National Highways „hauliers“ a STGO Sch. 5 jsou shodné. Police Scotland: po–pá 06:30–09:30 a 15:30–18:30 beze změny (stránka má jiný hash, text pravidla je shodný). Vánoční embargo National Highways: na GOV.UK primárně nedohledáno → UNVERIFIED, nejde o zrušení. Statutární víkendový zákaz: UNKNOWN. |
| CH, LI | NO_CHANGE: VRV 20261001 a SPARQL konsolidace/novely jsou shodné. LI VRV má stále verzi z 01.11.2026 (v59). |
| GR | NO_CHANGE (ΦΕΚ Β΄ 912/2026, Β΄ 3769/2017, Β΄ 1218/2017 se shodným hashem). Vyhledávání na Diavgeia má jiný hash (dynamické) a nebylo znovu vyhodnoceno → únor–prosinec 2027 dál AWAITING. |
| PL, SI, SK, LU | Primární texty se shodným hashem (PL 1040/1110/2423, SI Ur. l., SK 241 a 8 index, LU police). Konsolidační stránky SK 8 mají jiný hash a nebyly znovu vyhodnoceny. |
| CZ, HU, HR | Stránky zakonyprolidi/e-Sbírka, HU 190 a HR naredba mají jiný hash nebo nedostupné API e-Sbírky (3× chyba spojení) → změna obsahu nevyhodnocena. Stav registru zůstává (NO_CHANGE neověřen). |
| BG | SOURCE_UNAVAILABLE: BTA 403, api.bg chyba spojení. Konečné znění příkazu na 23.–28. 12. 2026 stále nedohledáno → UNKNOWN. |
| RO | SOURCE_UNAVAILABLE: mai.gov.ro 502. Stránky CESTRIN (cestrin.ro) mají shodný hash. |
| TR | SOURCE_UNAVAILABLE pro tento běh: kgm.gov.tr nedostupné (3 stránky). Koridorové nálezy z 10. 12. nelze dnes znovu potvrdit. Nejde o zrušení. |
| ostatní (rychlý průchod) | UNKNOWN. Změněné hashe úvodních stránek úřadů nic nedokazují. Nikdy NO_BAN. |

## Změny

- Nové zákazy: **0**. Změny dat, časů, limitů a výjimek: **0**. Zrušení: **0**. Změny stavu: **0**. Do registru se nic nezapisuje.
- Nové selhání zdrojů v tomto běhu (oproti 10. 12.): Wallex AGW (BE), e-Sbírka API (CZ), kgm.gov.tr (TR), mai.gov.ro (RO, 502),
  roads.org.mk (503), mup.gov.rs, pravo.by, gov.ie (403).
- Nálezy z 3. a 10. 12. čekající na zápis zůstávají beze změny. Patří k nim únorové řádky ES N-230, březen 2027 podle trvalých zákonů
  a SI typ „Velký pátek“, svátky 2027 pro PT VCI, zákazy sjezdů pro vozidla >12 m na rakouských dálnicích a vada `excluded_dates` u A12.
  Zapsat je lze až po uvolnění zámku.

## Brána a hrozící výpadek

`driving-bans:audit --mode full --max-sweep-age-days 8` na main: **FAIL** (exit 3), důvod `SWEEP_STALE: oldest jurisdiction check 14 days old (limit 8)`.
Na main chybí obnovení `last_checked` z PR #167. Prosinec 2026: PARTIAL, 11 ověřených, 5 částečně, 34 neověřených.
Leden 2027: PARTIAL, 9 ověřených, 3 částečně, 5 čeká na předpis, 33 neověřených. Žádná jurisdikce není STALE.

Pokud PR #167 bude sloučen, nejstarší kontrola bude z 10. 12. To splní limit 8 dní jen do 18. 12. Další čtvrtek (24. 12.)
proto potřebuje nový úplný průchod se zápisem do registru, a ten je možný jen bez držitele zámku.

## Rok 2027 – stav předpisů (17. 12.)

- **Opakující se zákon:** DE, CH, LI, CZ, SK, PL (letní režim MIXED), HU, SI, HR, LU, AT StVO §42/IG-L, PT VCI, FR (obecný režim).
- **AWAITING_PUBLICATION:** IT 2027, FR doplňkový výnos 2027, ES (DGT, CAT, PV, NA 2027), AT (Lueg, Fahrverbotskalender, A10 2027), GR (únor–prosinec), BG.

## Technické kontroly (main 6e071a6, beze změny registru)

lint:driving-bans PASS; lint:geographic-coverage PASS; typecheck PASS (0 chyb, 0 varování); test PASS (109 souborů, 1175 testů);
build PASS; audit `--mode full --max-sweep-age-days 8` **FAIL** (SWEEP_STALE, 14 dní).

## Doporučené termíny

- Posoudit a sloučit nebo uzavřít PR #167. Dokud trvá, žádný další běh nesmí zapisovat do registru.
- 18.–31. 12.: znovu AT RIS OGD (Lueg 2027 vycházel 27.–30. 12.), IT GU (dekret 2027), JORF (doplňkový výnos 2027), BOE (DGT 2027), BG konečný příkaz.
- Do 21. 1. 2027: zakódovat a ověřit březen 2027 (brána: WARN 21. 1., FAIL 28. 1.).
