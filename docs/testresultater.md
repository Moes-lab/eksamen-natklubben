# Testresultater (T152)

| | |
| --- | --- |
| Opgave | T152 – quickstart V1–V13 på en ren stak, ydelsesmålingen fra T147 og en afprøvet gendannelse (SC-009) |
| Dato | 10.12.2026 |
| Resultat | V1–V13 er bestået. Kørslen fandt to fejl, og begge er rettet: CSRF-tjekket i containeren (F5) og oprydningen i backup-scriptsene under Git Bash. Det langsomste ydelseskald tog 26 ms (krav: under 2 sekunder). Gendannelsen er afprøvet 10.12.2026. |

## Miljø

| | |
| --- | --- |
| Maskine | Windows 11 Home 10.0.26300, Docker 29.7.2, Docker Compose 5.5.0 og Node.js 24.14.1 til test-scripts |
| Stak | Et separat Compose-projekt (`natklub-verify`) bygget fra koden med `docker compose up --build`, med et tomt databasevolumen og port 3200. Opsætningen er som i drift. Kun porten og hemmelighederne er testværdier. |
| Versioner | App-image med Node.js 24.24.0 og Next.js 16.5.1. Database `postgres:17-alpine` (PostgreSQL 17.11). Playwright 1.65.2 med Chromium. |
| Kode | Commit `650a7cf` med Phase 11-ændringerne, som endnu ikke var committet |

Kørslen skete på udviklingsmaskinen, ikke på en anden fysisk maskine. En ren maskine blev efterlignet med en ny stak og en tom database. CI-jobbet `e2e` bygger stakken og kører E2E-testene på en ren Ubuntu-maskine ved hver pull request.

## Sådan blev der testet

- **V1–V11** blev kørt i quickstartens rækkefølge på den tomme database. Et script udførte trinene via REST-API'et og sammenlignede med de forventede tal (85 kontroller). Scriptet var et engangsværktøj til kørslen og ligger ikke i repoet. [quickstart.md](../specs/001-resultat-pr-aften/quickstart.md) er den gældende vejledning.
- **Brugerfladen** blev kontrolleret i browseren for V9 (beløbsfelter) og V12 (databasen nede). E2E-testene dækker desuden brugerfladen for V1, V2, V5–V8, V10 og V11.
- **V12 og V13** blev kørt med Docker-kommandoerne og scripts fra quickstarten. Nøgletallene blev gemt før og efter hvert trin og sammenlignet: alle aftener i januar 2026, periodens totaler og resultatet for 2026-01-03.

## Resultat pr. scenarie

| Scenarie | Kontrolleret | Kontroller | Resultat |
| --- | --- | --- | --- |
| Opsætning (afsnit 4) | Første login kræver ny adgangskode. shift1, booker1 og test1 oprettes og skal skifte startkoden. | 4/4 | Bestået |
| V1 Adgang og roller | Tabellen med fem kald for uden login og de tre roller. `/dashboard` uden login sender til `/login`. Fem forkerte koder giver `429` med `Retry-After: 900` (15 minutter), også med den rigtige kode. Login virker igen, når låsen er udløbet (prøvet efter 201 minutter). Når test1 deaktiveres, giver begge brugerens sessioner `401`, og login afvises. | 11/11 | Bestået |
| Testdata (afsnit 5) | Crew A, Crew B, DJ Alfa, DJ Beta og fire åbningsdage med foreslået aldersgrænse | 8/8 | Bestået |
| V2 Night report 1 | Omsætning 77.782,00 kr., foreløbig, fordi garderoben mangler. 675 gæster, heraf 600 betalende. Ingen blokerende mangler, og "Afslut aften" lykkes med bruger og tidspunkt. | 4/4 | Bestået |
| V3 Night report 2 | Aldersgrænse 18 og entrépris 60,00. Kassedifference −70,00 accepteres. Omsætning 73.050,00 kr., ikke foreløbig. | 4/4 | Bestået |
| V4 Night report 3 | Omsætning 93.250,25 kr. med ørerne. To events på samme åbningsdag, og dagen tælles én gang. | 3/3 | Bestået |
| V5 Udgifter og resultat | DJ-honorar, hotel fordelt som 2 × 750,00 med samme gruppe, bookeren kan ikke vælge Personale (`403`). Husleje 60.000,00 giver 15.000,00 pr. dag. Resultat 37.300,00 kr. med 0 kr. i afvigelse. Efter 2026-01-24: andel 12.000,00 og resultat 40.300,00, og oprettelsen står i historikken. | 11/11 | Bestået |
| V6 Dashboard | Tabsdag 2026-01-24 med −9.800,00. Januar: 255.282,25 − 30.500,00 = 224.782,25 − 60.000,00 = 164.782,25 kr. Barsalg 86,22 pr. betalende og 76,64 pr. gæst. Filtrene på eventtype og arrangør. | 7/7 | Bestået |
| V7 Søgning og nøgletal | Crew A giver tre aftener i én søgning, nyeste først. Crew C giver "Ingen aftener fundet". Aftenvisning, "Night report mangler", DJ Beta "bygger på én aften", lørdage side om side. Bookeren ser ikke resultat, faste udgifter, kasseopgørelse eller personaleudgifter. | 7/7 | Bestået |
| V8 Afslutning og historik | `409` med gæstetal og night report som mangler. Afslutning med bruger og tidspunkt. Shift manageren får `403` på en afsluttet aften. Manageren retter garderoben: 73.210,00 kr. og fuldt resultat 40.460,00 kr. Historikken viser gammel og ny værdi. | 6/6 | Bestået |
| V9 Validering | Alle ugyldige input i quickstartens tabel afvises med `422`. Kassedifference −70,00 accepteres. Samme dato to gange giver `409`. En ny registrering af entré opdaterer den eksisterende. I browseren giver "1.234,567" en feltfejl, før noget sendes, og "1.234,56" gemmes som 123456 øre. | 12/12 | Bestået |
| V10 Planlægning | Bookeren opretter 2027-01-08 med forslag 21. Shift manageren får `403` før datoen. Night reporten har event og arrangør på forhånd. "Skoleferie" og "Udelad særlige forhold". Før/efter: én aften før og to efter. Bemanding: 9.000,00 kr. og 80,4 %. | 7/7 | Bestået |
| V11 Could-funktioner | Barens resultat 47.910,25 kr. "Barudgifter mangler" på 2026-01-03. En brugt kategori kan ikke slettes (`409` "Kategorien er brugt og kan kun skjules") og skjules i stedet. Målet for lørdage markerer kun 2026-01-03. CSV for januar med BOM, semikolon, én linje pr. dag og en totallinje, som kolonnerne summer til. | 6/6 | Bestået |
| V12 Genstart og database nede | Se næste afsnit | Alle trin | Bestået |
| V13 Backup og gendannelse | Se næste afsnit | Alle trin | Bestået |

## V12: genstart og database nede

| Trin | Resultat |
| --- | --- |
| `docker compose restart app` | Alle nøgletal er de samme som før. |
| `docker compose down` uden `-v` og `docker compose up -d` | Alle nøgletal er de samme som før, fordi volumet `pgdata` blev bevaret. |
| `docker compose stop db` | API'et svarer `503` som `application/problem+json` med titlen "Databasen svarer ikke lige nu. Prøv igen om lidt." og uden stacktrace. Siderne Aftener og Dashboard viser samme tekst og en "Prøv igen"-knap. |
| `docker compose start db` | Systemet virker igen med de samme nøgletal. Appens container blev ikke genstartet: starttidspunktet var det samme før og efter. |

## V13: backup og gendannelse

Gendannelsen blev afprøvet **10.12.2026** i to runder, så begge sæt scripts er prøvet:

| Runde | Backup | Ændring efter backuppen | Gendannelse | Efter gendannelsen |
| --- | --- | --- | --- | --- |
| 1 | `sh scripts/backup.sh` i Git Bash | 2026-01-31 oprettes. Andelen af faste udgifter for 2026-01-03 falder til 10.000,00. | `scripts/restore.ps1 <fil> -Yes` i PowerShell | 2026-01-31 findes ikke (`404`), og resultatet for 2026-01-03 er igen 40.460,00 kr. |
| 2 | `scripts/backup.ps1` i PowerShell | Samme | `sh scripts/restore.sh <fil> --yes` i Git Bash | Samme |

Svaret "nej" til restore.sh's spørgsmål gav "Afbrudt. Intet er ændret." og ændrede intet. Efter hver backup og gendannelse var den midlertidige fil i databasecontaineren slettet. Testens backupfiler blev slettet bagefter.

## Fund under kørslen

| Fund | Hvad skete der | Rettelse |
| --- | --- | --- |
| CSRF-tjekket i containeren (F5) | Første kørsel gav 78 af 85 kontroller. "Afslut aften" og sletning af en kategori blev afvist med `403`, fordi de sendes uden body, og Hono sammenlignede `Origin` med containerens egen adresse. Det gav 6 fejlede kontroller i V2, V8 og V11. | Rettet i `_hono.ts` og dækket af test. Se F5 i [security-review.md](security-review.md). Anden kørsel på en ny, tom stak gav alle V2-, V8- og V11-kontroller bestået. |
| Oprydning i backup-scripts under Git Bash | backup.sh efterlod backupfilen i databasecontainerens `/tmp`. Git Bash og MSYS2 laver et argument, der begynder med `/`, om til en Windows-sti, før Docker ser det. Derfor ramte `rm -f /tmp/natklub.dump` en forkert sti. restore.sh havde samme fejl. | Stierne i containeren står nu inde i `sh -c '…'` ([backup.sh](../scripts/backup.sh) og [restore.sh](../scripts/restore.sh)). Kørt igen: `/tmp` er tom efter backup og gendannelse. |
| Fejl i kørselsscriptet, ikke i appen | Første kørsel lagde CSV'ens "mangler" sammen som tal. Anden kørsel læste fejlteksten i `detail`, men API'et sender den i `title`. | Scriptet blev rettet, og kontrollerne blev kørt igen med bestået resultat. |

## Ydelse (T147, SC-003)

`npm run perf` mod stakken med 156 åbningsdage i 2019 (torsdage, fredage og lørdage) med indtægter, gæstetal og udgifter. Hvert kald blev målt 10 gange efter ét opvarmningskald. Kravet er under 2 sekunder pr. kald.

| Kald | Laveste | Median | Højeste | Resultat |
| --- | ---: | ---: | ---: | --- |
| Resultat for en åbningsdag (`GET /opening-days/{date}/result`) | 9,7 ms | 11,8 ms | 14,9 ms | Bestået |
| Periodens rapport for hele året (`GET /reports/period`) | 16,7 ms | 19,5 ms | 26,0 ms | Bestået |

Målt 10.12.2026 på udviklingsmaskinen. Målingerne ligger i `test-results/perf.json`.

## Automatiske test

Alle kørt 10.12.2026 på den endelige kode:

| Test | Resultat |
| --- | --- |
| `npm run lint` | 0 fejl. 2 advarsler om en ubrugt import i to af EvilCharts' diagramfiler. De fandtes før Phase 11. |
| `npm run typecheck` | Ingen fejl |
| `npm test` (enheds-, integrations- og kontrakttest) | 380 af 380 test i 31 filer |
| `npm run test:contract` | 3 af 3. Alle 54 operationer i kontrakten findes i det genererede dokument (T146). |
| `npm run build` | Bygget uden fejl |
| `npm run test:e2e` mod stakken | 88 af 88 (44 test på desktop og mobil) |
| Tilgængelighed (axe-core) | 0 fund på 23 sider i 5 visninger. Se [tilgaengelighed.md](tilgaengelighed.md). |
