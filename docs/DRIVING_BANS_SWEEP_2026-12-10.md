# Čtvrteční kontrola zákazů jízd 10. 12. 2026 (r11)

- Základ: main `fe8c5210f100eecb0e74855a1682e0e4eaca54e1`, dataset `2026-12-08.r10-jan-feb-2027.geo50` →
  `2026-12-10.r11-thursday-sweep.geo50`. SHA-256 snímku před změnou: `edc2c086a2ee12965b8f555271f6069f568625e011a4ab1cb0152ebfd397f913`.
- Zámek jediného zapisovatele (`npm run driving-bans:writer-lock`): **FREE** (22 otevřených PR, žádný držitel, žádný opuštěný draft) v 05:48 i znovu před zápisem.
- Horizont `publicationWindow()`: 2026-12-10..2027-12-10 (Europe/Prague). Operační horizont: 2026-12-10..2027-01-31; následující měsíc 2027-02.
- `window` zůstává 2026-09-01..2027-02-28. `reviewed_through` ani `last_verified` se nemění; `last_checked` je obnoven u všech 50 identit
  podle skutečných časů načtení (úplný čtvrteční průchod).
- Kontrola zdrojů: **PARTIAL**. 365 zaznamenaných načtení ve 4 skupinách (A 64, B 84, C 60, D 157); důkazy
  `data/driving-bans/source-reviews/2026-12-10-thursday/`. Hluboká kontrola 23 jurisdikcí, rychlý průchod 27.

## Výsledek podle jurisdikcí (prosinec 2026 – únor 2027)

| Země | Výsledek |
| --- | --- |
| AT | NO_CHANGE: StVO §42 shodný hash pro 10. 12. 2026, 31. 1., 31. 3. a 10. 12. 2027; FTRG, IG-L A12 shodné. Poslední BGBl. II 365/2026 (9. 12.) – žádné nařízení o zákazu jízd. Lueg 2027, Fahrverbotskalender 2027, A10 2027: AWAITING_PUBLICATION. |
| DE | NO_CHANGE §30 StVO, Ferienreiseverordnung (NeuRIS). Nízkovodní výjimky BW/RP/NRW po 31. 10. dál UNKNOWN; HE neurčeno; saarland.de 403. |
| CH, LI | NO_CHANGE (VRV 20261001 shodný hash; LI VRV v59, v60 neexistuje). |
| ES | NO_CHANGE – BOE-A-2026-1255, -6095, -2625, -2147 a xlsx DGT bajtově shodné. Žádné usnesení DGT/CAT/PV/NA 2027 v BOE 3.–9. 12. |
| PT | NO_CHANGE – DL 155-A/2026, Portaria 281/2019 shodné. |
| FR | NO_CHANGE – arrêtés 2021 a 2026 shodné; doplňkový výnos 2027 v JORF (DILA open data, 26. 11.–10. 12.) nevyšel. Légifrance 403. |
| IT | NO_CHANGE pro prosinec; dekret 2027 nevyšel (GU SG č. 282–286; č. 287 se ještě nahrávalo). |
| CZ, SK, PL, HU, SI, HR, LU | NO_CHANGE (shodné nebo znovu přečtené texty; žádné nové novely v e-Sbírce, Slov-Lexu, Sejm ELI). |
| GR | NO_CHANGE – ΦΕΚ Β΄ 912/2026, Β΄ 3769/2017, Β΄ 1218/2017 shodné; žádná nová ΚΥΑ na Diavgeia. |
| BG | SOURCE_UNAVAILABLE – BTA a api.bg (403/reset); konečné znění příkazu 23.–28. 12. stále nedohledáno. |
| RO | PARTIAL – CNAIR (cestrin.ro) prosincové seznamy omezení hmotnosti/rozměrů (193 + 323 řádků), ne víkendové/sváteční zákazy; nezakódováno. Sváteční nařízení SOURCE_UNAVAILABLE. |
| TR | NO_CHANGE – KGM: mosty 15 Temmuz (O-1) a FSM (O-2) bez nákladních vozidel; ADR tunelové úseky beze změny. Víkendy/svátky UNKNOWN. |
| BE, UK, NL | UNKNOWN (obecný zákaz HGV); nadrozměrné: Flandry/Valonsko, Police Scotland po–pá 06:30–09:30 a 15:30–18:30 beze změny. National Highways stránka se změnila, slovo „embargo“ nenalezeno → UNVERIFIED, ne zrušení. |
| ME, AL, CY | SOURCE_UNAVAILABLE. |
| ostatních 24 (rychlý průchod) | UNKNOWN – žádný primární text nic nedokazuje; nikdy NO_BAN. |

## Změny v registru (r11)

- Úplný čtvrteční průchod: `last_checked` všech 50 identit + záznam `review_log` u každé jurisdikce a nový globální záznam
  `2026-12-10.r11-thursday-sweep` (`full_registry_sweep: true`, `sweep_result: PARTIAL`).
- AT `awaiting_publication`: oprava popisu (most Lueg je na A13; nařízení pokrývá A12/A13/A14; v roce 2026 režim trval do 3. 10.).
- Žádné pravidlo nepřidáno, nezměněno ani zrušeno. Nové zákazy: 0. Zrušení: 0.

## Nálezy jen jako důkaz (nezakódováno)

- **ES únor 2027**: prodloužené řádky přílohy II a) N-230 (pá 5., 12., 19., 26. 2. 17–24 směr Francie; ne 7., 14., 21., 28. 2. 13–20 směr Benabarre).
  Podle politiky r10 (test „February awaits the 2027 DGT resolution“) se únor nezveřejňuje, dokud není známo, kdy vstoupí v platnost usnesení DGT 2027.
- **Březen 2027 (recurring law)** – skupina C/A spočítala výskyty: CZ (neděle, 26. a 29. 3. 13–22), SK (neděle, 26. a 29. 3. 06–22), PL >12 t (27. 3. 18–22, 28.–29. 3. 08–22),
  HU (13. 3. 22:00–15. 3. 22:00, 25. 3. 22:00–26. 3. 22:00, 27. 3. 22:00–29. 3. 22:00 + víkendy), SI (neděle 08–22, 26. 3. 14–22 – v registru chybí typ „Velký pátek 14–22“, 29. 3. 08–22),
  HR (26. 3. 15–23, 29. 3. 14–23; D2 neděle), LU, CH (26. a 29. 3.), LI (29. 3.), DE (26. a 29. 3.), AT (29. 3.). U HR a HU nebylo hledání novel po 3. 12. dokončeno.
  Březen musí být zakódován a ověřen nejpozději do čtvrtka 28. 1. 2027 (brána: WARN 21. 1., FAIL 28. 1.).
- **PT 2027**: VCI Porto bude potřebovat sváteční výjimky 2027 (26. 3., 27. 5., 10. 6., 5. 10., 1. 11., 1. 12., 8. 12.).
- **PL**: letní režim 2027 pá 25. 6. – ne 29. 8. (Dz.U. 2023 poz. 1211).
- AT: zákazy sjezdů pro vozidla >12 m (BGBl. II 289/2020, 290/2020) stále platí a nejsou zakódovány.

## Selhání zdrojů (ochrana proti robotům nebyla obcházena)

gesetze-im-internet.de (TLS reset → NeuRIS), saarland.de 403, Légifrance 403, imt-ip.pt (Incapsula), DRE vyhledávání (JS), wetten.overheid.nl (Anubis),
legilux (JS), Brussels Mobility, PSNI 403, uradni-list.si (TLS), promet.si (reset), BTA/api.bg (403/reset), cnadnr.ro, legislatie.just.ro, mt.ro,
monitoruloficial.ro, politiaromana.ro (TLS), gov.me, astynomia.gr 403, adilet.zan.kz (TLS), transportstyrelsen.se a gov.sm (reset), BOE souhrn 10. 12. (404, ještě nevyšel), GU č. 287.
Pozn.: během průchodu sdílely skupiny pomocný skript; omylem zapsané řádky byly přesunuty do správných logů (A, D) a log C obsahuje jen vlastní prefixy.

## Technické kontroly (větev, po změně)

lint:driving-bans PASS; lint:geographic-coverage PASS; typecheck PASS (0 chyb); test PASS (109 souborů, 1176 testů); build PASS;
`driving-bans:audit --mode full --max-sweep-age-days 8` **PASS** (nejstarší kontrola 0 dní; 2026-12 PARTIAL 11V, 2027-01 PARTIAL 9V/5A, 2027-02 PARTIAL 9V/6A).
Na main před změnou by brána 11. 12. spadla na stáří kontroly (> 8 dní).

## Doporučené termíny

- 15.–23. 12.: AT RIS OGD (Lueg/A10 2027, Fahrverbotskalender), IT dekret 2027 (GU), FR doplňkový výnos 2027, BG konečný příkaz, ES DGT 2027 (BOE).
- Do 21. 1. 2027: zakódovat a ověřit březen 2027 pro CH, CZ, HR, HU, LI, LU, PL, SI, SK (vč. typu SI „Velký pátek“).
