# Čtvrteční kontrola zákazů jízd 24. 12. 2026 (r12)

- Základ: main `fcf45a9b905990c38398a89202dda7c054310ca5`, dataset `2026-12-10.r11-thursday-sweep.geo50` → `2026-12-24.r12-thursday-sweep.geo50`.
  SHA-256 snímku před změnou: `66e500e1ae6bbab70fb7fc14ac89d91d31aca62a03d589d7723d56a5d1be3196`.
- Zámek zapisovatele: **FREE** před zápisem i po něm (26 otevřených PR, žádný držitel).
- Horizont: 2026-12-24..2027-12-24. `window` zůstává 2026-09-01..2027-02-28.
- Kontrola zdrojů: **PARTIAL**. 373 zaznamenaných načtení, 134 se shodným hashem, 105 bez HTTP 200.
  Důkazy: `data/driving-bans/source-reviews/2026-12-24-thursday/` (`evidence.json`, `fetchlog.tsv`).

## Změny v registru

| Země | Změna |
| --- | --- |
| AT | **Nový zákaz.** Lueg 2027, BGBl. II 385/2026 z 23. 12.: nad 7,5 t, soboty 9. 1.–27. 2. 2027, 07–15 h, oba směry (na jih A12/A13/A14, na sever jen A13). |
| ES | **Nový zákaz.** Navarra, Resolución 6302E/2026: tranzit se 4 a více nápravami a nad 7,5 t, denně 06–22 h, N-121-A, NA-1210 a N-121-B, od 18. 12. do otevření tunelů. |
| ES | **Dříve chybějící zákaz.** Valladolid, VP-3001 a VA-101: nad 7,5 t a ADR, nepřetržitě od 24. 8. 2026 do otevření dalšího úseku A-11. |
| FR | **Výjimky.** Sběr drůbeže na jatka a likvidace chovů při nákaze od 23. 12. (NOR TRAT2634221A). Termíny zákazů se nemění; výjimky neplatí pro Île-de-France. |

- `last_checked` je obnoven u všech 50 identit podle skutečných časů načtení. `last_verified` se nemění.
- AT `reviewed_through` se posouvá na 2027-02-28, protože nařízení Lueg 2027 je přečtené. AT zůstává neúplné.
- Zrušené zákazy: 0. Nové NO_BAN: 0.

## Jen důkazy, v registru nezakódováno

- **IT 2027:** dekret MIT č. 282 z 11. 12. je podepsaný, ale platí až dnem vydání v GU. V č. 297 a 298 není, č. 299 (24. 12.) se ještě nahrávalo.
  Leden podle přílohy: 1., 3., 6., 10., 17., 24. a 31. 1., vždy 09–22 h. Text je z kopie na webu Confartigianato Trasporti. Stav AWAITING.
- **RO (tisk):** DN7 Pitești–Veștem nad 7,5 t, 24. 12. 18–22 h, 25. a 26. 12. 06–22 h.
- **BG (tisk):** nad 12 t, Trakia, Hemus, Struma a I-1; 24. 12. 09–14 h ze Sofie, 28. 12. 12–20 h do Sofie.
- **BY (tisk):** minský okruh MKAD, od 1. 1. 2027 denně 06–21 h zákaz pro nákladní vozidla s přívěsem nebo návěsem, pilotní režim.
- **DE:** nízkovodní výjimky BW a NRW podle IHK a tisku skončily 20. 12. Další prodloužení nenalezeno, úřední potvrzení chybí.
- **AT březen–říjen 2027:** další dny Lueg jsou v `evidence.json` a čekají na posun `window`.
- **ES:** NA-1210 má i 24hodinový zákaz ADR a zvláštních vozidel. Je zapsaný jako mezera, ne jako událost.

## Stále nevydané předpisy 2027

IT (vydání v GU), FR doplňkový kalendář (JORF 22.–24. 12.), ES DGT, Katalánsko a Baskicko (BOE 17.–23. 12.; 24. 12. ještě nevyšlo),
GR ΚΥΑ 2027, BG příkaz API, AT Fahrverbotskalender a kalendáře A10.

## Rozsah kontroly

- **Text znovu přečten nebo bajtově shodný:** AT, DE, ES, FR, CZ, SK, HU, HR, SI, LU, LI, CH, PL, PT, GR.
  U SI se dnes nenačetly dva věstníky (83/2016 a 67/2025).
- **BE:** Justel a svátky AWV shodné; Wallex a Brusel nedostupné. **UK:** špičková omezení Police Scotland beze změny, vánoční embargo nedohledáno.
- **Ostatní země:** jen rychlý průchod (úřední stránky a vyhledávání). Nic nedokazuje, stav UNKNOWN. CY: všechny stránky 403 nebo 404.
- **Hlavní výpadky:** api.bg, BTA, cnadnr.ro, kgm.gov.tr, e-Sbírka API, saarland.de, Légifrance, umwelt.nrw.de, gai.gov.by. Ochrana proti robotům se neobcházela.

## Stav a testy

- PRIMARY_VERIFIED 9 (CH, CZ, HR, HU, LI, LU, PL, SI, SK), UNVERIFIED 40, SOURCE_UNAVAILABLE 1.
- HAS_BAN 16, NO_BAN 0, UNKNOWN 34: AD, AL, AM, AZ, BA, BE, BG, BY, CY, DK, EE, FI, GE, IE, IS, KZ, LT, LV, MC, MD, ME, MK, MT, NL, NO, RO, RS, RU, SE, SM, TR, UA, UK, XK.
- lint, lint:geographic-coverage, typecheck, testy (1180/1180) a build: PASS. Čtvrteční brána (`--max-sweep-age-days 8`): **PASS**.

## Další termíny

- Hned po vydání GU s dekretem 282: zapsat italský kalendář 2027 (první zákaz je 1. 1. 2027).
- Do 28. 1. 2027: březen 2027 pro ověřené země a AT Lueg, jinak brána spadne.
