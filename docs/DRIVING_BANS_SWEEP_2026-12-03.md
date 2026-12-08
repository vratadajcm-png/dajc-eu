# Čtvrteční kontrola zákazů jízd 3. 12. 2026 – pouze důkazy, registr nezměněn

Stav doručení: **DELIVERY_BLOCKED_BY_OPEN_REGISTRY_PR**. `data/driving-bans/canonical.json` nebyl upraven
(pravidlo jediného zapisovatele z 2. 11. 2026): otevřený draft PR #156 (`claude/driving-bans-daily-2026-11-29`,
commit `5d65fa1`) mění tento soubor oproti main (`git diff --quiet origin/main...refs/pr/156` ≠ 0; obsah se
liší i od main, nejde o již sloučené commity). Ostatních 31 otevřených PR soubor nemění (plná historie, `--unshallow`).
Tento dokument a `data/driving-bans/source-reviews/2026-12-03-thursday/` jsou jen důkazní podklad; nezvyšují
datum právního ověření, `last_checked`/`last_verified` ani datum poslední úplné kontroly.

- Základ: main `b71055985fae6ce761cbc68a9863a587598d05cc`, dataset `2026-11-28.r8-new-year-eves-pt.geo50`,
  SHA-256 snímku před změnou `f39d57c5d58e4f3d38b4c84e23663285b092906b6c3377c949fb1c91d78a2086`.
- Ověřené období datasetu (`window`) 2026-09-01..2026-12-31 – **neposouvá se** (`reviewed_through` není v
  `DRIVING_BANS_CANONICAL.md` zaveden a žádná jurisdikce s `coverage_complete=true` nebyla ověřena pro celé rozšíření).
- Plánovací horizont `publicationWindow()`: 2026-12-03..2027-12-03 (Europe/Prague).
- Kontrola zdrojů: **PARTIAL** – 199 načtení (195 primárních se SHA-256), 97 nálezů, 60 selhání zdrojů.
  Hluboká kontrola: AT, DE, CH, LI, ES (vč. CAT/BAS/Navarra), PT, FR, IT, BE, UK, LU, NL, CZ, SK, PL, HU, SI, HR,
  GR, BG, RO, ME, TR; ostatní identity jen rychlý průchod (stav UNKNOWN / SOURCE_UNAVAILABLE).

## Prosinec 2026 – opětovné ověření

| Země | Výsledek |
| --- | --- |
| AT | NO_CHANGE dat (StVO §42, IG-L A12, sektorový zákaz – shodné hashe jako 19. 11.). Trasová nařízení 2026 končí 31. 12. |
| DE | NO_CHANGE §30 StVO. Nízkovodní výjimky BW/RP/NRW: úřední stránky stále končí 31. 10. 2026, prodloužení nepotvrzeno (UNKNOWN, ne zrušení). HE neurčeno; saarland.de 403 = SOURCE_UNAVAILABLE. |
| CH, LI | NO_CHANGE dat. LI VRV verze 59 (01.11.2026), čl. 89–91a beze změny. |
| ES | NO_CHANGE – BOE-A-2026-1255 a texty CAT/BAS/Navarra bajtově shodné; seznam DGT „diciembre“ odpovídá všem 72 zakódovaným řádkům přílohy II. |
| PT | NO_CHANGE – VCI Porto, svátky 1., 8., 25. 12. vyloučeny. |
| FR, IT | NO_CHANGE (FR vč. Nového roku; IT DM 325: 6, 8, 13, 20, 25, 26, 27. 12., 09–22). |
| CZ, SK, PL, HU, SI, HR, LU, BE | NO_CHANGE oproti zakódovanému stavu. |
| GR | NO_CHANGE – ΦΕΚ Β΄ 912/2026 shodný hash; 24. 12., 27. 12., 31. 12. odpovídají. |
| BG | UNKNOWN – jen návrh příkazu 2026 (23. 12. 14–20, 24. 12. 9–14 z Sofie, 28. 12. 12–20 k Sofii, >12 t); konečný text nedohledán. |
| RO, ME | SOURCE_UNAVAILABLE. |

## Nálezy k zapracování po uvolnění registru (se zvýšením `sequence`, stabilní ID)

| Země | Typ | Nález |
| --- | --- | --- |
| AT | CHANGED (vada) | `at-igl-a12-winter-weekday-2026` platí do 2027-04-30, ale `excluded_dates` obsahuje jen 8., 25., 26. 12. 2026 → 1. 1., 6. 1. a 29. 3. 2027 by začínaly ve 20:00 místo 23:00 (svátky 23–05). Chybí pravidlo svátečních nocí 2027. |
| AT | NEW_BAN | Zákaz sjezdů pro vozidla >12 m (délka, ne hmotnost): A12 Wattens po–so 06–10 (BGBl. II 289/2020); A13 Innsbruck Süd po–so 07–11 a 15–18 (BGBl. II 290/2020); výjimka zdroj/cíl ve vyjmenovaných obcích. |
| CH | CHANGED (výjimky) | Profil `ch-standing`: výjimky čl. 91a VRV ve znění od 1. 7. 2026 (AS 2026 226) – živá zvířata, zboží podléhající zkáze do 1 dne, pásová vozidla do 3,5 t, stavby silnic/infrastruktury. Data zákazů beze změny. |
| LI | SOURCE_VERSION | `li-vrv` v58 → v59. |
| ES | NEW_BAN (leden) | DGT „Restricciones diciembre y enero 2027“ podle prodlužovací klauzule: N-230 směr Francie pá 1., 8., 15., 22., 29. 1. 17–24; N-230 směr Benabarre ne 3., 10., 17., 24., 31. 1. 13–20; ADR a zvláštní přepravy 1., 3., 6., 10., 17., 24., 31. 1. 08–24. Prosincové ADR řádky přílohy V stále nezakódovány. |
| ES (Navarra) | NEW_BAN | Resolución 24E/2025 (BOE-A-2026-2147): N-121-C ≥4 nápravy v tranzitu; NA-8607/NA-8608 Tafalla >7,5 t; ADR neděle/svátky + 3. 12. 2026. Nic nezakódováno. |
| ES (CAT) | NEW_BAN (leden) | ISP/300/2026 „aplicación análoga“: Aran pá/ne + 6. 1.; zimní pyrenejské soboty/neděle. |
| PT | CHANGED | DL 155-A/2026 (VCI Porto) nemá konec platnosti → `valid_to` 2026-12-31 prodloužit. ADR Portaria 281/2019 nezakódována. |
| FR | CHANGED | Víkendová a Île-de-France pravidla končí 2026-12-31; chybí IdF 1.–2. 1. 2027. Doplňkový roční výnos 2027 nevyšel (2026 neměl lednová data). |
| CZ | NEW (leden) | §43 z. 361/2000 beze změny i ve znění 222/2026 Sb. (účinnost 31. 12. 2026, týká se jen informačního systému). 1. 1. 2027 13–22 + neděle. |
| SK | NEW (leden) | 1. 1. a 6. 1. 2027 06–22 + neděle; 15. 9. 2027 opět den zákazu (pozastavení platilo jen 2026). |
| PL | NEW (leden) | Jen 1. 1. 2027 08–22 (>12 t); 6. 1. není v §2, 31. 12. bez předvečerního omezení. |
| SI | NEW (leden) | 1. a 2. 1. 2027 08–22 (Odredba přečtena přes PISRS). |
| HR | NEW (leden) | Ne 3. 1. 12–23, 5. 1. 15–23, 6. 1. 14–23; D2 nedělní pravidlo prodloužit. |
| LU, CZ, SK, SI, HR, DE, CH, LI, AT | CHANGED | Týdenní pravidla končí 2026-12-31 a je nutné je prodloužit podle trvalého zákona. |
| DE | OPRAVA ZADÁNÍ | 6. 1. není dnem zákazu podle §30(4) StVO (uzavřený výčet) – nezavádět. |
| GR | NEW_BAN (leden) | ΦΕΚ Β΄ 912/2026 už obsahuje 1. 1. 16–22 (A1), 3. 1. 15–21 (A2), 6. 1. 15–21 (A2), >3,5 t. Trvalé rozhodnutí Β΄ 3769/2017 (souběžné silnice, výjimky Β΄ 1218/2017) načteno, tabulky silnic nezakódovány. |
| BG | NEW_BAN | API 27. 11.: silnice III-801 Vakarel–Belitsa–Panagyurishte km 0–22, zákaz vozidel s přívěsem/návěsem do 30. 4. 2027. Počasím podmíněná omezení >12 t se mění denně (nepřevádět na události). Hemus Topli Dol – práce přerušeny 28. 11.–11. 1. |
| BE | VERIFIED (nadrozměrné) | Flandry: so 12:00 – ne 24:00, 24. 12. 16:00 – 25. 12. 24:00, 31. 12. 16:00 – 1. 1. 24:00 (26. 12. ne). Valonsko: so 22:00 – ne 24:00, bez svátků. Obecný zákaz HGV: UNKNOWN. Brusel SOURCE_UNAVAILABLE. |
| UK | VERIFIED (nadrozměrné, Skotsko) | Police Scotland po–pá 06:30–09:30, 15:30–18:30. Statutární víkendový zákaz neuveden. Devon & Cornwall vánoční embargo jen SECONDARY (Cloudflare). |
| NL | PARTIAL | RDW časová okna pro výjimečnou přepravu (např. šířka >5,00 m jen 22–06). Obecný stav UNKNOWN. |
| TR | PARTIAL (koridory) | KGM: trvale bez nákladních vozidel na mostech 15 Temmuz a FSM (využít Yavuz Sultan Selim, O-7); ADR zakázány na úsecích Abant–Kaynaşlı (O-4), Düziçi–Nurdağı, Cengizhan–Onur, Belevi–Söke, Eminlik–Pozantı. Víkend/svátky neuvedeny → UNKNOWN, ne NO_BAN. |

## OWNER_DECISION_REQUIRED

1. **Baskicko 2. a 6. 1. 2027** – Otázka: zakódovat lednová data uvedená přímo v příloze II předpisu 2026 (2. 1. 11–14 směr Kantábrie,
   6. 1. 16–21 směr Bilbao), přestože prodlužovací klauzule vylučuje „restricciones con fechas concretas“? Navržená bezpečná
   varianta: zveřejnit jako UNVERIFIED s právní poznámkou (ne NO_BAN). A = zakódovat jako platné (letáček baskické vlády
   je uvádí); B = nekódovat do vydání předpisu 2027. Zdroj: BOE-A-2026-2625. Náklady/soukromí: žádné; riziko: chybná informace řidičům.
   Mezitím může pokračovat vše ostatní.
2. **Katalánsko – zimní Pyreneje leden 2027 „por analogía“** – Začíná období 2. 1. nebo první celý víkend a zahrnuje 1. a 6. 1.?
   Bezpečná varianta: UNVERIFIED do vydání kalendáře 2027. Zdroj: ISP/300/2026 (transit.gencat.cat).

## Rok 2027 – stav předpisů

- **Opakující se zákon (data odvoditelná):** DE (§30 StVO, Ferienreiseverordnung), CH, LI, CZ, SK, PL (letní prázdniny závisí na
  samostatném nařízení – MIXED), HU, SI, HR, LU, AT StVO §42/IG-L, PT VCI, FR (obecný režim), ES – opakující se řádky po prodloužení.
- **AWAITING_PUBLICATION:** IT (dekret 2027 nevyšel v GU č. 269–281), FR (doplňkový výnos 2027), ES (DGT 2027, CAT, BAS, Navarra),
  AT (Fahrverbotskalender 2027, A10, Lueg 2027 – v roce 2026 so 10. 1.–14. 3.; dřívější vydání 27.–30. 12.),
  GR (únor–prosinec 2027), BG.
- **SOURCE_UNAVAILABLE:** RO (cnadnr.ro, legislatie.just.ro, mt.ro, politiaromana.ro), ME (gov.me), AL, CY, saarland.de (403),
  Légifrance (403), imt-ip.pt (Incapsula), uradni-list.si (TLS), promet.si, legilux (jen JS), PSNI (403), Brussels Mobility,
  api.bg, gesetze-im-internet.de (TLS reset – použit testphase.rechtsinformationen.bund.de). Ochrana proti robotům nebyla obcházena.

## Technické kontroly (main b710559, beze změny registru)

lint:driving-bans PASS; typecheck PASS (0 chyb); test PASS (101 souborů, 1094 testů); build PASS;
`driving-bans:audit --mode full --max-sweep-age-days 8` **FAIL** (exit 3): `active_window_reviewed=false`, `sweep_age_days=30.6`,
0/50 plně ověřených v aktivním okně, 34 UNKNOWN. Bez úpravy canonical.json nelze obnovit.

## Doporučené termíny

- Po sloučení/uzavření PR #156: jeden registrový PR s výše uvedenými nálezy (leden 2027 + oprava A12).
- Znovu zkontrolovat 15.–31. 12.: AT trasová nařízení (RIS OGD), IT dekret 2027 (GU), FR doplňkový výnos, BG konečný příkaz (BTA 18.–22. 12.),
  ES DGT 2027 (BOE).
