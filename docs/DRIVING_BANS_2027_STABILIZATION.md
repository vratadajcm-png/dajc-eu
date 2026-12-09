# Driving Bans – stabilizace na rok 2027 (8. 12. 2026)

Stav registru: `2026-12-08.r10-jan-feb-2027.geo50`. Důkazní záznam:
`data/driving-bans/source-reviews/2026-12-08-jan-feb-2027.json` (32 nových primárních
zdrojů se sha256, změny pravidel, nová pravidla, stav jurisdikcí před a po).

## 1. Zámek jediného zapisovatele – vyřešeno sloučením, bez ztráty dat

Registr blokoval draft #156 (denní kontrola 29. 11., BG/RO). Čtvrteční kontrola 3. 12.
(#157) proto skončila `DELIVERY_BLOCKED_BY_OPEN_REGISTRY_PR` a její nálezy nešly zapsat.

Řešení (nic se nepřepisuje ani nezahazuje):

| PR | Obsah | Stav ve větvi `claude/gifted-allen-2jt1wo` |
|---|---|---|
| #156 | r9: BG zimní omezení > 12 t, RO DN7 | sloučeno merge commitem (historie zachována) |
| #157 | důkazy čtvrteční kontroly 3. 12. | sloučeno; záznam převeden do `review_log` (`2026-12-03.thursday-sweep`) |
| #164 | úřední sbírky a výchozí místa pro 2027 | sloučeno |
| #150 | ověření úředních PDF ve Weekly | sloučeno |

Jediným zapisovatelem registru je teď PR #165. Po jeho sloučení se #156, #157, #164
a #150 uzavřou jako nahrazené, protože jejich commity už v `main` budou. Pravidlo
jednoho zapisujícího v rutinách porovnává `origin/main...<head>`, takže je pak
nebude blokovat.

Automatická ochrana proti opuštěným draftům a souběžným zápisům je popsána
v části 7.

## 2. Model platnosti (podrobně `docs/DRIVING_BANS_CANONICAL.md`)

- Každé pravidlo má `legal_nature`:
  - `PERMANENT_LAW` – trvalý zákon nebo vyhláška,
  - `REGIONAL_RULE` – trvalá regionální úprava,
  - `ANNUAL_REGULATION` – předpis vydávaný na každý rok,
  - `TEMPORARY_RESTRICTION` – dočasné omezení.
- Trvalá pravidla mají `valid_to: null` a povinné `validity_basis`. Umělý konec
  31. 12. už nemají. Zveřejnění omezuje jen `review_window`, tedy skutečně ověřené
  období.
- Ověření jurisdikce se posuzuje na **operačním horizontu**: dnešek až konec
  příštího měsíce.
- 12měsíční výhled je samostatná metrika (`outlook`, `monthly_coverage`). Stavy
  měsíce jsou:
  - `VERIFIED`,
  - `PARTIAL`,
  - `UNVERIFIED`,
  - `AWAITING_OFFICIAL_PUBLICATION`.
- `NO_BAN` vyžaduje ověřený celý výhled. `UNKNOWN` nikdy neznamená „bez zákazu“.
- Když čas překročí `reviewed_through` bez nové kontroly, jurisdikce spadne do
  UNVERIFIED (fail-closed). Ověřené události ale zůstávají zveřejněné.

## 3. Leden a únor 2027 – výsledek

Zkontrolováno 8. 12. 2026 v úředních zdrojích: RIS, BOE/DGT, Fedlex, Gesetze im
Internet, Légifrance, e-Sbírka, Slov-Lex, ISAP, Njt, PIS, NN, Legilux, DRE, ET.

| Měsíc | VERIFIED | PARTIAL | AWAITING_OFFICIAL_PUBLICATION | UNVERIFIED |
|---|---|---|---|---|
| prosinec 2026 (od 8. 12.) | 11: CH, CZ, FR, HR, HU, IT, LI, LU, PL, SI, SK | 5: AT, DE, ES, GR, PT | – | 34 |
| leden 2027 | 9: CH, CZ, HR, HU, LI, LU, PL, SI, SK | 3: DE, GR, PT | 5: AT (Lueg), BG, ES, FR, IT | 33 |
| únor 2027 | 9: CH, CZ, HR, HU, LI, LU, PL, SI, SK | 2: DE, PT | 6: AT (Lueg), BG, ES, FR, GR, IT | 33 |
| březen–prosinec 2027 | 0 | březen CH, LI: jen noční zákaz z 28. 2. přes půlnoc | 5–6: BG, ES, FR, GR, IT (březen i AT) | zbytek |

Poznámky k tabulce:

- 33–34 jurisdikcí UNVERIFIED v sobě mají i země, které zákazy pro kamiony nemají
  nebo je v registru zatím nemají. Takový stav není prohlášení „bez zákazu“.
- RO je `SOURCE_UNAVAILABLE`.

### Zveřejněné události (simulace, stejná data, bez další kontroly)

| Okamžik | `main` (r8) | tato větev (r10) | ověřené jurisdikce (r10) |
|---|---|---|---|
| 8. 12. 2026 | 419 | 1 084 | 9 |
| 28. 12. 2026 | 58 | 723 | 9 |
| 31. 12. 2026 | 24 | 689 | 9 |
| 1. 1. 2027 | 8 | 673 | 9 |
| 2. 1. 2027 | **0** | 646 | 9 |
| 1. 2. 2027 | **0** | 209 | 0, pokud březen nebude do 31. 1. zkontrolovaný (fail-closed; události z ověřeného února zůstávají; brána to hlásí jako FAIL už 28. 1.) |

`main` by od 2. 1. 2027 zveřejňoval prázdný kalendář pro všech 50 jurisdikcí. To
byl hlášený výpadek a tato větev mu brání.

Od 2. 1. 2027 hlásí PL `PRIMARY_VERIFIED` a zároveň `ban_state UNKNOWN`. Polsko má
zákazy jen ve vyjmenované svátky (§ 2 nařízení Dz.U. 2423). 6. ledna mezi ně nepatří
a v lednu ani únoru už žádný další není. Pro velikonoční zákaz 28.–29. 3. 2027 se
`NO_BAN` netvrdí.

### Nová pravidla pro leden a únor 2027 (20)

- **CZ:** 1. 1. 13–22 h.
- **SK:** 1. a 6. 1. 06–22 h.
- **PL:** 1. 1. 08–22 h.
- **SI:** 1. a 2. 1. a 8. 2. 08–22 h.
- **HR:** svátky 3., 5. a 6. 1.
- **DE:** 1. 1. 00–22 h.
- **AT:**
  - 1. a 6. 1. 00–22 h,
  - A12 noční zákaz 23–05 h v noci 1. a 6. 1.
- **CH:** 1. 1. 00–24 h.
- **LI:** 1. a 6. 1. 00–24 h.
- **FR (Île-de-France):** okolo 1. 1. (výjezd i vjezd; 2. 1. 06–10 h).
- **GR:** 1. 1. (A1), 3. 1. a 6. 1. (zpáteční vlny).
- **ES:**
  - A2: N-230 hranice s Francií, pátky v lednu 17–24 h,
  - A2: N-230 Benabarre, neděle v lednu 13–20 h.

Trvalá pravidla změněná na otevřená (`valid_to: null`): 30 pravidel
- AT: noc, sobota, neděle;
- LI, LU, DE, FR včetně Île-de-France;
- CH, CZ, SK, HU, SI, HR (D2), PT (VCI Porto);
- ES: A7 a katalánské trvalé úseky.

## 4. Neověřitelné jednoznačně → UNKNOWN (nezapsáno, nejde o NO_BAN)

| Jurisdikce | Položka | Důvod | Selhání v registru |
|---|---|---|---|
| ES – Baskicko | dny s datem z přílohy II rezoluce 2026: 2. 1. 11–14 h (směr Kantábrie) a 6. 1. 16–21 h (směr Bilbao) | prorogace rezoluce výslovně vylučuje omezení s konkrétním datem; rezoluce 2027 nevyšla | `ES_PV_JANUARY_2027_DATED_ROWS_UNKNOWN_PROROGATION_EXCLUDES_CONCRETE_DATES` |
| ES – Katalánsko | Pyreneje (zimní víkendy) a Val d'Aran (pátky, neděle, 6. 1.) v lednu 2027 | „aplicación análoga“ neuvádí začátek ani zacházení se svátky; kalendář 2027 nevyšel | `ES_CAT_PYRENEES_ARAN_JANUARY_2027_ANALOGOUS_APPLICATION_NOT_DETERMINABLE` |
| ES – Navarra | Resolución 24E/2025 (BOE-A-2026-2147) | zatím nezakódováno | `ES_NAVARRA_RESOLUTION_24E_2025_NOT_ENCODED` |
| ES | příloha V (ADR), dny v lednu 2027 | jen ADR; běžné kamiony se netýká | `ES_ANNEX_V_ADR_JANUARY_2027_DAYS_NOT_EVENT_ENCODED` |
| AT | A12/A13 zákaz výjezdu pro soupravy delší než 12 m | zatím nezakódováno | `AT_A12_A13_EXIT_BANS_OVER_12M_LENGTH_NOT_ENCODED` |
| GR | trvalé tabulky rozhodnutí B3769/2017 | zatím nezakódováno | `GR_PERMANENT_2017_DECISION_B3769_TABLES_NOT_ENCODED` |
| BG | III-801 zákaz přívěsů do 30. 4. 2027 | zatím nezakódováno | `BG_III_801_TRAILER_BAN_TO_2027_04_30_NOT_ENCODED` |

Kvůli každé z těchto položek jsou dotčené měsíce PARTIAL nebo AWAITING a nikdy
VERIFIED.

## 5. Čeká na úřední vydání (`awaiting_publication`)

| Jurisdikce | Předpis | Období |
|---|---|---|
| FR | arrêté – calendrier 2027 | 1. 1.–31. 12. 2027 |
| IT | decreto – calendario 2027 | 1. 1.–31. 12. 2027 |
| ES | Resolución DGT 2027 (přílohy II, V, VII; Katalánsko, Baskicko) | 1. 1.–31. 12. 2027 |
| BG | sezonní a sváteční omezení 2027 | 1. 1.–31. 12. 2027 |
| GR | ΚΥΑ 2027 | 1. 2.–31. 12. 2027 (leden pokrývá ΚΥΑ 912/Β/2026) |
| AT | Lueg (A13) – dočasné nařízení po 31. 12. 2026 | 1. 1.–31. 3. 2027 |

Jakmile předpis vyjde, zapíše se cíleným PR stejným postupem jako r10:
nový zdroj se sha256, přesné pravidlo a nový `reviewed_through`.

## 6. Další postup pro zbytek roku 2027

1. Březen 2027 do čtvrtka 28. 1. 2027, protože od 1. 2. ho zahrne veřejný horizont
   (brána: WARN 21. 1., FAIL 28. 1.; CH a LI hlásí PARTIAL už teď):
   - Velikonoce 28.–29. 3.,
   - Velký pátek 26. 3. (CH, AT, DE regionálně, SK, CZ),
   - AT Lueg.
2. FR, IT, ES, BG a GR: zapsat do 7 dní od vydání (sleduje čtvrteční rutina).
3. Duben–prosinec: postupně po měsících, vždy alespoň příští měsíc dopředu.
   Operační horizont je dnešek až konec příštího měsíce.

## 7. Automatizace

Viz `docs/DRIVING_BANS_THURSDAY_GATE.md`:

- měsíční stavy brány,
- vyhodnocení podle plánovaného slotu,
- expirace zámku opuštěných draftů,
- optimistická kontrola souběhu.
