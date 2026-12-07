# Audit Driving Bans a EU Oversize Weekly — 7. 12. 2026

Stav k 7. 12. 2026 kolem 23:50 (Praha), `main` = `b282d24`. Audit jen četl. Neměnil
registr, obsah, issues ani PR. Nejde o právní ověření nad rámec vzorků v oddílu 4.

## Shrnutí

| Oblast | Stav | Hlavní zjištění |
| --- | --- | --- |
| Driving Bans: data do 31. 12. 2026 | OK | Ověřené vzorky odpovídají úřednímu textu. 415 nadcházejících událostí v 16 zemích. |
| Driving Bans: pokrytí od 1. 1. 2027 | **KRITICKÉ** | Od 2. 1. 2027 bude veřejná stránka i kalendář (ICS) bez jediné země a události. Plán na leden 2027 (sloučit do 30. 11.) není splněný. |
| Driving Bans: proces | **VYSOKÉ** | Zápis do registru blokuje draft #156. Nálezy z #157 (celý leden 2027) proto nejdou zapsat. Čtvrteční gate v současném nastavení nemůže projít. |
| Weekly: doručení | **VYSOKÉ** | W50 je veřejně dostupný, ale watchdog i issue #159 dál hlásí „BLOCKED“. Falešný poplach způsobuje 8 archivních draft PR. Stejně skončí i W51. |
| Weekly: redakce | STŘEDNÍ | W47, W48 a W49 nevyšly. W50 má 1 zprávu a vyšel o 30,5 h později. |
| Technika | OK | 102 testovacích souborů / 1097 testů prošlo. Lint Driving Bans prošel, technická kontrola registru také. |

## 1. Driving Bans

### 1.1 Co funguje

- Ověřené období datasetu `2026-11-28.r8-new-year-eves-pt.geo50` je 1. 9.–31. 12. 2026.
  Na 8. 12.–31. 12. připadá 415 nadcházejících událostí: AT, CH, CZ, DE, ES, FR, GR, HR, HU,
  IT, LI, LU, PL, PT, SI, SK.
- Veřejná stránka https://www.dajc.eu/driving-bans je poctivá. Uvádí, že úplná kontrola
  je po termínu a kalendář může být neúplný. Neověřené země nezobrazuje. Chybějící
  událost nikdy nevydává za „bez zákazu“.
- Vzorky ověřené proti úřednímu textu (oddíl 4) sedí včetně netriviálních případů:
  - SK: zákaz jen „v posledný deň pracovného pokoja“, takže o Vánocích jen neděle 27. 12.
  - CH: 26. 12. 2026 není dnem zákazu, protože Vánoce připadají na pátek.

### 1.2 KRITICKÉ: od 1. 1. 2027 nebude co zobrazit

Registr má ověřené období jen do 31. 12. 2026. Veřejné zobrazení ukazuje plovoucích
12 měsíců. Simulace veřejného pohledu (`getDrivingBansSnapshot` + `officialDrivingBansView`)
nad současným `main`:

| Okamžik (UTC) | Zemí na stránce | Nadcházejících událostí |
| --- | --- | --- |
| 8. 12. 2026 12:00 | 16 | 415 |
| 28. 12. 2026 12:00 | 10 | 53 |
| 1. 1. 2027 12:00 | 6 | 4 (jen přesahy z 31. 12.: FR, HU, LU) |
| 2. 1. 2027 12:00 | **0** | **0** |

- 1. 1. 2027 je den zákazu v řadě zemí. Podle trvalých předpisů a nálezů v #157 jde
  o CZ, SK, PL, SI, DE, AT, CH a LI. Stránka ani předplatitelé ICS ho neuvidí.
- Plán `docs/DRIVING_BANS_JANUARY_2027_PLAN.md` schválil vlastník 2. 11. Počítal s datovým
  PR „leden 2027“ k revizi do 25. 11. a se sloučením do 30. 11. Takový PR neexistuje.
  Podle téhož plánu musí být **únor 2027 ověřený do 31. 12. 2026**.

### 1.3 VYSOKÉ: zápis do registru je zablokovaný

- Platí pravidlo jediného zapisovatele. Draft [#156](https://github.com/vratadajcm-png/dajc-eu/pull/156)
  (BG/RO, denní kontrola 29. 11.) mění `canonical.json` a od 29. 11. leží
  neschválený. Je za `main` (`behind`).
- Proto [#157](https://github.com/vratadajcm-png/dajc-eu/pull/157) (čtvrteční kontrola
  3. 12.) obsahuje jen důkazy ve stavu `DELIVERY_BLOCKED_BY_OPEN_REGISTRY_PR`. Jsou v něm
  všechny lednové nálezy pro AT, ES, PT, FR, CZ, SK, PL, SI, HR, GR a BG. Dál prodloužení
  týdenních pravidel podle trvalého práva a 2× `OWNER_DECISION_REQUIRED`:
  - Baskicko 2. a 6. 1. 2027;
  - Katalánsko, zimní Pyreneje „por analogía“.
- Dokud vlastník nerozhodne o #156 (sloučit, nebo zavřít), nelze připravit žádný
  registrový PR, tedy ani lednový.

### 1.4 VYSOKÉ: čtvrteční gate je trvale červený

[Driving Bans Thursday gate](https://github.com/vratadajcm-png/dajc-eu/actions/workflows/driving-bans-thursday.yml)
a alert [#161](https://github.com/vratadajcm-png/dajc-eu/issues/161):

- `--max-sweep-age-days 8` vyžaduje, aby ověřené období pokrylo celé plovoucí okno
  12 měsíců (teď 8. 12. 2026–8. 12. 2027). Ověřené období datasetu končí 31. 12. 2026,
  takže `active_window_reviewed` je vždy `false`. Gate nemůže projít, dokud nebude ověřený
  celý rok dopředu.
- V `review_log` dosud není ani jedna úplná kontrola (`full_registry_sweep: true`).
  Poslední záznam typu sweep je z 2. 11. (stáří 35 dní).
- 4. 12. gate selhal s chybou „Scheduled full sweep is Thursday-only“. GitHub totiž spustil
  čtvrteční cron až v pátek v 06:58 UTC (asi o 22 h později), viz běh
  [47285482263](https://github.com/vratadajcm-png/dajc-eu/actions/runs/47285482263).
  Uvedený důvod selhání je zavádějící: kontrola se dívá na den skutečného spuštění, ne na plánovaný slot.
- Důsledek: červený stav je trvalý, takže #161 neodliší novou závadu od známého stavu.

### 1.5 STŘEDNÍ: monitor úředních zdrojů (běh 4. 12.)

Běh [47311583564](https://github.com/vratadajcm-png/dajc-eu/actions/runs/47311583564), 72 zdrojů:

| Ukazatel | Hodnota |
| --- | --- |
| Úspěšně načteno | 49 z 68 (72 %) |
| Změněných dokumentů | 19 |
| `SOURCE_UNAVAILABLE` | 11 |
| `ACCESS_BLOCKED` | 7 |
| Ve frontě `SOURCE_CHANGED_LEGAL_REVIEW_REQUIRED` | 32 |
| Prošlých důkazů | 8 |

Rakouský RIS vrací robotům 503 (je nutné rozhraní OGD). Slovinské zdroje mají síťové
chyby, u DE nastávají timeouty. Fronta právní revize roste rychleji, než se zpracovává.

### 1.6 Známé věcné mezery, které čekají na zápis (z #157)

Na prosinec nemají vliv chybné události: zakódované prosincové údaje #157 potvrdil beze
změny. Jde o chybějící omezení nebo o vady, které se projeví až po prodloužení období:

- **AT:** pravidlo `at-igl-a12-winter-weekday-2026` platí do 30. 4. 2027, ale
  `excluded_dates` obsahují jen 8., 25. a 26. 12. 2026. Po prodloužení by 1. 1., 6. 1.
  a 29. 3. 2027 začínaly ve 20:00 místo ve 23:00.
- **AT:** nejsou zakódované zákazy sjezdů pro vozidla delší než 12 m (A12 Wattens,
  A13 Innsbruck Süd).
- **BG:** vánoční omezení nad 12 t (23., 24. a 28. 12.) existují jen jako návrh příkazu,
  takže zůstávají UNKNOWN. Dál nejsou zakódovaná počasím podmíněná omezení nad 12 t
  a uzavírka silnice III-801.
- **ES:** prosincové řádky přílohy V (ADR) nejsou zakódované, Navarra také ne.
- **PT:** pravidlo pro VCI Porto má `valid_to` 2026-12-31, přestože DL 155-A/2026 konec
  platnosti neuvádí.
- **FR:** pravidla pro víkendy a Île-de-France končí 31. 12. a chybí Île-de-France na 1.–2. 1. 2027.
- **CH:** nejsou zapsané výjimky čl. 91a VRV ve znění od 1. 7. 2026.

### 1.7 Pokrytí 50 jurisdikcí

- HAS_BAN: 16 zemí. UNKNOWN: 34 zemí. Plně ověřená v aktivním okně: 0 z 50.
- 30 jurisdikcí nemá primární zdroj: AD, AL, AM, AZ, BA, BY, CY, DK, EE, FI, GE, IE, IS, KZ,
  LT, LV, MC, MD, MK, MT, NL, NO, RO, RS, RU, SE, SM, TR, UA a XK.
- Připravenost konektorů:

  | Stav | Počet |
  | --- | --- |
  | `SOURCE_IDENTIFIED` | 143 |
  | `LICENCE_PENDING` | 16 |
  | `ACCESS_PENDING` | 2 |
  | `TECHNICALLY_DOCUMENTED` | 2 |

- [#164](https://github.com/vratadajcm-png/dajc-eu/pull/164) (úřední sbírky a výchozí
  místa pro rok 2027, jen metadata) je bez konfliktů a CI prošla.

### 1.8 Otevřené PR bez rozhodnutí

Drafty k Driving Bans, Intelligence a AI ze začátku listopadu: #78, #96, #97, #98 a #99.
Další registrové PR: #156, #157 a #164. Hromadící se drafty zvyšují riziko kolize
s pravidlem jediného zapisovatele.

## 2. EU Oversize Weekly

### 2.1 Bilance vydání

| Týden | Stav | Zpráv |
| --- | --- | --- |
| W43 | nevyšlo | — |
| W44 | vyšlo 23. 10. | 3 |
| W45 | vyšlo 30. 10. | 2 |
| W46 | vyšlo 6. 11. | 6 |
| W47 | nevyšlo (veto, #139) | — |
| W48 | nevyšlo (veto, #145, #147, #149; opravený návrh #148 je draft) | — |
| W49 | nevyšlo (veto, #152, #154, #155) | — |
| W50 | vyšlo 5. 12. v 18:28 Praha místo 4. 12. ve 12:00 | 1 |

Od W47 vyšlo jedno vydání ze čtyř.

### 2.2 VYSOKÉ: falešné BLOCKED po zveřejnění W50

- W50 je veřejně dostupný. Kontrola 7. 12.: článek vrací 200 a je v `/news` i v RSS.
  PR [#163](https://github.com/vratadajcm-png/dajc-eu/pull/163) byl sloučen 5. 12.
  v 17:28:07 UTC.
- Přesto selhávají všechny další běhy watchdogu
  ([6. 12.](https://github.com/vratadajcm-png/dajc-eu/actions/runs/47673836952),
  [7. 12.](https://github.com/vratadajcm-png/dajc-eu/actions/runs/47917567358))
  i ověřovací krok publikace s chybou
  `STALE_PRS: unresolved edition PRs: #158, #155, #154, #152, #149, #147, #145, #139`.
  Issue [#159](https://github.com/vratadajcm-png/dajc-eu/issues/159) proto dál tvrdí
  „[Weekly BLOCKED] 2026-W50“.
- Příčina: `scripts/verify-weekly-publication.mjs` (ř. 50–55) bere každý otevřený PR
  `automation/weekly-YYYY-wNN*` do cílového týdne včetně jako nevyřešený.
  - Archivní PR zamítnutých návrhů ale mají podle záznamu
    `docs/WEEKLY_W47_EDITORIAL_AUDIT.md` zůstat otevřené jako drafty. Obě pravidla si
    odporují.
  - `check-weekly-publication.mjs` je bere jen jako varování.
  - `classifyEditionPulls` (`scripts/lib/publish-gate.mjs`) už zamítnuté PR rozpozná podle
    značky `REJECTED_BY_CLAUDE` / `DAJC_WEEKLY_STATE:EDITORIAL_REJECTED|BLOCKED`.
- Důsledek: i bezvadné vydání W51 (pátek 11. 12., 12:00) skončí ve stavu „failure“
  a skutečná závada nepůjde odlišit od falešného poplachu.
- Možnosti:
  - **A (doporučená):** ve watchdogu přeskočit draft PR se značkou zamítnutí. Malá úprava
    kódu a test.
  - **B:** archivní PR zavřít. Uzavřený PR zachová commit i diskusi, stejně jako u #130.
    Vyžaduje rozhodnutí vlastníka.

### 2.3 STŘEDNÍ: souběh (race condition) při sloučení

- V běhu [47537438308](https://github.com/vratadajcm-png/dajc-eu/actions/runs/47537438308)
  se volal `gh pr checks --required` hned po založení PR #163. Kontroly ještě neexistovaly,
  výstup nebyl JSON a skript `merge-reviewed-weekly.mjs` (ř. 14) skončil chybou
  „Cannot read main required checks“.
- PR se sloučil až o 1 h 42 min později v běhu spuštěném watchdogem.
- Oprava: stav „no required checks reported“ brát jako čekající a nechat ho projít
  existující smyčkou opakování (50 × 30 s).

### 2.4 NÍZKÉ: zavádějící souhrn běhu

Běh [47547983087](https://github.com/vratadajcm-png/dajc-eu/actions/runs/47547983087)
vypsal „Outcome: resumed protected merge … and verified delivery“, přestože ověření doručení
selhalo. Podmínka v posledním kroku workflow kontroluje jen výsledek kroku resume.

### 2.5 STŘEDNÍ: redakční propustnost a zbytečné placené běhy

- Cyklus W50 měl mezi 3. a 5. 12. 11 běhů a všechny skončily jako „failure“. Dva návrhy
  byly zamítnuty (#158, #160), třetí se oprava zúžila na jedinou zprávu.
- Důvody vet ve W47–W50 se opakují:
  - přeposlané a sekundární zdroje (FleetIntel, blogy, Eurasian Annals, Nasha Niva);
  - zastaralé položky (stránka RDW z 20. 8.);
  - nadsazení zdroje (TII);
  - události před sledovaným týdnem.
- Příčina je na vstupu: vyhledávání přivádí neúřední zdroje a placený zápis se spouští
  dřív, než se zdroj odfiltruje podle úrovně.
- [#150](https://github.com/vratadajcm-png/dajc-eu/pull/150) (ověřování úředních PDF
  před redakční kontrolou) je od 23. 11. otevřený, není draft a není sloučený.

### 2.6 NÍZKÉ: obsah W50

- Věcně odpovídá zdroji. Putevi Srbije 30. 11. 2026 uvádí kontroly na všech pěti nájezdech,
  zákaz nad 12 t, kamery a rozhodnutí ministerstva.
- Oznámení je ale z 30. 11., tedy před sledovaným týdnem 7.–13. 12., a článek ho neoznačuje
  jako trvající stav. Stejné kritérium přitom recenzent uplatnil u Estonska.
- `publishedAt: 2026-12-05T15:46:11Z` je čas přípravy. Článek byl veřejně dostupný až po
  sloučení v 17:28:07 UTC a nasazení. Záznam W47 přitom požaduje skutečnou dostupnost
  evidovat zvlášť.
- Kosmetické vady:
  - čtenář vidí surové časové razítko ISO;
  - popis „European road freight briefing … in Serbia“ je neobratný;
  - titulek má přes 130 znaků.

### 2.7 NÍZKÉ: zpoždění plánovače GitHub Actions

- Žádný čtvrteční cron z 3. 12. (Weekly 03:17, 09:17 a 15:17 UTC; Driving Bans 00:37,
  09:17 a 19:37 UTC) neproběhl 3. 12. První běhy přišly až 4. 12. mezi 01:26 a 09:59 UTC.
- „Denní“ monitor je naplánovaný na po a st v 06:00 UTC a běží o 8–24 h později.
- Weekly to vyrovnává opakovanými pokusy. Gate Driving Bans na tom selhává (viz 1.4).

## 3. Doporučení podle priority

1. **Dnes, vlastník:** rozhodnout #156 (sloučit, nebo zavřít). Uvolní se tím registr.
2. **Do 18. 12.:** sloučit registrový PR „leden 2027“ z nálezů #157:
   - prodloužit týdenní pravidla CZ, SK, SI, HR, LU, DE, CH, LI a AT podle trvalého práva;
   - přidat lednové svátky;
   - opravit `excluded_dates` u A12;
   - rozhodnout Baskicko a Katalánsko.

   Mezi 15. a 31. 12. pak znovu zkontrolovat roční předpisy: IT dekret 2027, FR doplňkový
   výnos, AT Fahrverbotskalender 2027, BG a ES DGT 2027. **Únor 2027 do 31. 12.**
3. **Před čtvrtkem 10. 12.:** opravit `STALE_PRS` ve watchdogu (varianta A v 2.2). Po ověření
   W51 aktualizovat nebo zavřít #159.
4. Opravit souběh při sloučení (2.3) a souhrn běhu (2.4).
5. **Rozhodnutí vlastníka:** gate Driving Bans měřit podle data, do kterého je registr
   ověřený. Například „ověřeno alespoň 45 dní dopředu“ při zachování zobrazení na
   12 měsíců. To odpovídá návrhu „měsíc po měsíci“ v lednovém plánu.

   Kontrolu „Thursday-only“ navázat na plánovaný slot (`github.event.schedule`), ne na
   den skutečného spuštění.
6. Weekly: vyhledávat nejdřív úřední zdroje (využít registr zdrojů a domény z #164), filtrovat
   podle úrovně zdroje před placeným zápisem a rozhodnout #150 a #148.
7. Uklidit staré drafty navazující na Driving Bans: #78 a #96–#99.

## 4. Co audit ověřil a jak

- Lokálně na `main` `b282d24`:
  - `npx vitest run`: 102 souborů / 1097 testů, vše prošlo;
  - `npm run lint:driving-bans`: PASS;
  - `npm run driving-bans:audit`: `TECHNICAL_CHECK_COMPLETE`, `LEGAL_REVIEW_INCOMPLETE`;
  - `npm run lint:geographic-coverage`: OK.
- Rozvinutí pravidel přes `expandRules` pro 7. 12. 2026–10. 1. 2027 (431 událostí).
  Simulace veřejného pohledu pro data v tabulce 1.2.
- GitHub API: běhy workflow, logy selhaných jobů, issues #153, #159 a #161, PR #139–#164.
- Úřední texty načtené 7. 12. 2026:
  - Slov-Lex, zák. 8/2009 Z.z. ve znění k 1. 10. 2026, § 39 odst. 1 a 2;
  - Fedlex, VRV SR 741.11, stav k 1. 10. 2026, čl. 91 odst. 1;
  - Putevi Srbije, oznámení z 30. 11. 2026.
- Živý web: `/driving-bans`, `/news`, `/news/rss.xml` a článek W50 vrací 200.
- **Neověřeno:** právní obsah ostatních zemí. PL 24. 12. vychází jen z poznámky v registru,
  data IT z DM 325 a ES z registru. Audit nespouštěl žádné placené API ani výzkum
  a nic neměnil.
