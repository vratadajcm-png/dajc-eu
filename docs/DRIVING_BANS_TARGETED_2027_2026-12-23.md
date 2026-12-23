# Cílená kontrola předpisů pro rok 2027 (23. 12. 2026) – jen důkazy

Není to čtvrteční úplný průchod. `data/driving-bans/canonical.json` se nemění, takže PR nedrží zámek zapisovatele. Data `last_checked`, `last_verified` a `reviewed_through` zůstávají beze změny.
Důkazy: `data/driving-bans/source-reviews/2026-12-23-targeted-2027/`.

## K zápisu při nejbližším průchodu

1. **ES, Navarra – nový zákaz, v registru chybí.** Resolución 6302E/2026 (BOE-A-2026-26791), účinná od 18. 12. 2026 do obnovení provozu v tunelech Belate a Almandoz.
   - Tranzit nákladních vozidel se 4 a více nápravami a hmotností nad 7,5 t: denně 06:00–22:00.
   - Úseky: N-121-A km 5+400–66+000, NA-1210 km 26+950–34+950 a celá N-121-B.
   - ADR na NA-1210: zákaz 24 hodin denně s výjimkou místního zásobování.
   - Výjimky a objízdná trasa jsou v `evidence.json`.
2. **FR – dvě nové výjimky** od 23. 12. 2026 (Arrêté du 18 décembre 2026, NOR TRAT2634221A): sběr drůbeže na porážku a likvidace chovů při nákaze. Termíny zákazů se nemění.
3. **BG – vánoční omezení nad 12 t** (23., 24. a 28. 12.): zatím jen z tisku, úřední zdroje jsou nedostupné. Nezapisovat jako ověřené bez primárního textu.

## Předpisy 2027, které stále nevyšly

| Země | Zkontrolováno |
|---|---|
| FR – doplňkový kalendář | JORF 17.–22. 12. |
| IT – dekret MIT | GU č. 293–297 (17.–22. 12.) |
| ES – DGT, Katalánsko, Baskicko | BOE 17.–23. 12. |
| AT – Lueg, Fahrverbotskalender | RIS OGD, 23. 12. |

Nevydaný předpis znamená AWAITING_PUBLICATION, nikdy NO_BAN. ASFINAG už zveřejnil kalendář pro Lueg na rok 2027, ale jeho web automatické stažení odmítá (403). Termíny proto nejsou přečtené.

## Zdroje označené monitorem 17. 12.

U CZ, SK, HU, HR, LU a DE byl znovu přečten text rozhodných ustanovení. Hmotnosti, časy a svátky odpovídají registru. U ostatních zemí změněné hashe posouzeny nebyly.
