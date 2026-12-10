# Quickstart: Resultat pr. åbningsdag

**Fase**: 1 (`/speckit-plan`) · **Dato**: 2026-12-07 · **Spec**: [spec.md](spec.md) ·
**Plan**: [plan.md](plan.md) · **Kontrakt**: [contracts/openapi.yaml](contracts/openapi.yaml) ·
**Roller**: [contracts/README.md](contracts/README.md) · **Datamodel**: [data-model.md](data-model.md)

Guiden viser, hvordan systemet startes på en ren maskine, og hvordan man efterprøver, at forløbene
virker fra ende til anden. Scenarierne V1–V13 bygger på hinanden og køres i rækkefølge på en tom
database. Tallene kommer fra de tre anonymiserede night reports (spec, Clarifications) og er lagt på
syntetiske datoer i januar 2026. Gæstetal og udgifter er opdigtede, fordi rapporterne ikke indeholder
dem.

## 1. Forudsætninger

| Værktøj | Bruges til | Tjek |
| --- | --- | --- |
| Docker Desktop med Compose v2 | Kører app og database | `docker compose version` |
| Git | Henter koden | `git --version` |
| Node.js 24 LTS og npm | Kun automatiske test og lokal udvikling | `node --version` |
| Git Bash (anbefalet) eller PowerShell | Kommandoerne i guiden | – |

Port 3000 skal være ledig (ellers sættes `APP_PORT`). Databasen har ingen port udadtil.

## 2. Opsætning

```bash
git clone <repo-url>
cd <repo>
cp .env.example .env          # PowerShell: Copy-Item .env.example .env
```

Udfyld `.env`. Alle variabler er påkrævede, og compose stopper med en fejl, hvis én mangler.

| Variabel | Eksempel | Bemærkning |
| --- | --- | --- |
| `POSTGRES_USER` | `natklub` | |
| `POSTGRES_PASSWORD` | lang og tilfældig | Kun bogstaver og tal, da den også står i `DATABASE_URL` |
| `POSTGRES_DB` | `natklub` | |
| `DATABASE_URL` | `postgres://natklub:<kode>@db:5432/natklub` | Værten er compose-servicen `db` |
| `COOKIE_SECURE` | `false` | `true` i drift bag HTTPS |
| `INITIAL_MANAGER_USERNAME` | `manager` | Bruges kun, når der ingen brugere er |
| `INITIAL_MANAGER_PASSWORD` | 12–128 tegn | Skal skiftes ved første login |
| `TZ` | `Europe/Copenhagen` | Tidszone for logs |
| `APP_PORT` | `3000` | Port på værtsmaskinen |
| `APP_ORIGIN` | `http://localhost:3000` | Adressen brugerne åbner appen på; CSRF-tjekket godtager kun denne Origin (flere adskilles med komma). `https://…` i drift |

Kontrollér, at `.env` ikke kan komme i git: `git check-ignore .env` skal udskrive `.env`.

## 3. Start og stop

```bash
docker compose up --build -d
docker compose ps             # app og db står som "healthy"
docker compose logs app       # migrationer kørt, første manager oprettet, server lytter på 3000
```

Åbn <http://localhost:3000>. Uden login sendes man til `/login`.

`docker compose down` stopper stakken og beholder data i volumet `pgdata`.

> **Advarsel:** `docker compose down -v` sletter volumet og dermed alle registrerede tal. Brug det
> kun til at starte forfra på en testmaskine, og tag backup først (V13).

## 4. Første login og brugere

1. Log ind med `INITIAL_MANAGER_USERNAME` og `INITIAL_MANAGER_PASSWORD`. Systemet kræver en ny
   adgangskode, før noget andet kan bruges.
2. Opret under **Indstillinger → Brugere**: en shift manager (`shift1`), en booker (`booker1`) og en
   testbruger med rollen booker (`test1`) til V1.
3. API-dokumentationen ligger på <http://localhost:3000/api/v1/docs> (Swagger UI, kræver login).
   Alle API-kald i scenarierne kan prøves dér.

API-kald fra terminalen (Git Bash). I PowerShell skal man skrive `curl.exe`, fordi `curl` er et alias
for `Invoke-WebRequest`.

```bash
BASE=http://localhost:3000/api/v1
# login <bruger> <kode> gemmer session-cookien i <bruger>.jar og udskriver statuskoden
login() { curl -s -o /dev/null -w '%{http_code}\n' -c "$1.jar" -H 'Content-Type: application/json' \
  -H 'Origin: http://localhost:3000' -d "{\"username\":\"$1\",\"password\":\"$2\"}" "$BASE/auth/login"; }
login manager '<ny kode>'                  # 200
curl -s -b manager.jar "$BASE/auth/me"     # brugernavn og rolle
```

## 5. Testdata

| Dato | Ugedag | Events (type) | Arrangør · lineup | Tal fra |
| --- | --- | --- | --- | --- |
| 2026-01-02 | fredag | Klubaften (`club_night`) | Crew A | Ingen (planlagt aften) |
| 2026-01-03 | lørdag | Klubaften (`club_night`) | Crew A · DJ Alfa | Night report 2 |
| 2026-01-17 | lørdag | Metalkoncert (`early_event`) og Klubaften (`club_night`) | Crew B · DJ Beta | Night report 3 |
| 2026-01-24 | lørdag | Klubaften (`club_night`) | Crew B | Syntetisk tabsdag (oprettes i V5) |
| 2026-01-30 | fredag | Klubaften (`club_night`) | Crew A · DJ Alfa | Night report 1 |

**Forberedelse (booker):** Opret arrangørerne Crew A og Crew B, DJ'erne DJ Alfa (lokal) og DJ Beta
(international) og åbningsdagene 2026-01-02, 2026-01-03, 2026-01-17 og 2026-01-30 som i tabellen.
Aldersgrænsen er udfyldt med ugedagens forslag (fredag og lørdag 21) og kan ændres.

Beløb skrives i kroner med komma i brugerfladen. API'et bruger øre: 26.050,00 kr. = `2605000`.

**Demodata (valgfrit):** Til demonstration uden scenarierne kan `SEED_DEMO_DATA=true` og
`DEMO_USER_PASSWORD` sættes i `.env` før første start (README, Demodata). Så indsættes opdigtede
aftener relativt til driftsdatoen og brugerne `demo.manager`, `demo.shift` og `demo.booker`.
Scenarierne V1–V13 forudsætter en tom database, så de køres uden demodata.

## 6. Valideringsscenarier

### V1 · Adgang og roller (US-05, SC-007)

Stier er relative til `/api/v1`.

| Kald | Uden login | Shift manager | Booker | Manager |
| --- | --- | --- | --- | --- |
| `GET /auth/me` | 401 | 200 | 200 | 200 |
| `GET /users` | 401 | 403 | 403 | 200 |
| `GET /fixed-costs?month=2026-01` | 401 | 403 | 403 | 200 |
| `GET /reports/period?from=2026-01-01&to=2026-01-31` | 401 | 403 | 403 | 200 |
| `GET /docs` (Swagger UI) | 401 | 200 | 200 | 200 |

- En browser uden login, der åbner `/dashboard`, sendes til `/login` og ser ingen tal.
- Fem forkerte adgangskoder for `test1`: sjette forsøg giver `429` med `Retry-After`, også med den
  rigtige kode. Efter 15 minutter virker login igen.
- Manageren deaktiverer `test1`: brugerens næste kald giver `401`, og login afvises.
- Den fulde matrix (54 operationer × anonym og tre roller) testes automatisk (afsnit 7).

### V2 · Registrering med en manglende kilde – night report 1 (US-14, US-15, US-16, US-17, FR-035, SC-002)

Shift manageren åbner **Registrering** for 2026-01-30 på en telefon (eller i en browser med
telefonbredde):

| Felt | Værdi |
| --- | --- |
| Entré | 26.050,00 |
| Indebar | 44.507,00 |
| Udebar | 7.225,00 |
| Garderobe | Mangler – begrundelse "Kassen kunne ikke printe" |
| Kasseopgørelse (difference · byttepenge ved start · kontant i alt) | 165,00 · 580,00 · 800,00 |
| Gæster (betalende · gæsteliste · bakkemønt · ledsagere) | 600 · 40 · 25 · 10 |
| Night report | Stemning 4, aftenens forløb og noter til opfølgning |

Vælg **Åbn night report** fra registreringen. Kontrollér datoen, udfyld rapporten, vælg
**Gem night report**, og gå **Tilbage til registrering** for at afslutte aftenen.

Forventet:

- Omsætning i alt er **77.782,00 kr.** og markeret som foreløbig, fordi garderoben mangler. Night
  reportens håndtastede total var 78.582,00 kr., fordi kontant i alt (800,00) var lagt oven i.
  Kasseopgørelsen indgår ikke i omsætningen.
- Gæster i alt er 675, heraf 600 betalende.
- Kontrol (manager): `curl -s -b manager.jar "$BASE/opening-days/2026-01-30/revenues"` giver
  `"totalOre": 7778200` og `"isProvisional": true`, og garderoben har `"status": "missing"`.
- **Hvad mangler** har ingen blokerende punkter, fordi garderoben er registreret som "mangler" med en
  begrundelse. **Afslut aften** lykkes, og aftenen står som afsluttet med bruger og tidspunkt.
- Registreringen tager højst 10 minutter. Det måles med stopur i brugertesten (SC-002).

### V3 · Lukket kilde, negativ difference og egen aldersgrænse – night report 2 (FR-004, FR-035, FR-036)

Bookeren ændrer 2026-01-03: aldersgrænse 18 (forslaget var 21) og entrépris 60,00. Shift manageren
registrerer:

| Felt | Værdi |
| --- | --- |
| Entré | 22.420,00 |
| Indebar | 44.690,00 |
| Udebar | Lukket (0 kr.) |
| Garderobe | 5.940,00 |
| Kasseopgørelse | −70,00 · 690,00 · 1.670,00 |

Forventet:

- Omsætning i alt er **73.050,00 kr.**, og indtægterne er ikke foreløbige, fordi en lukket kilde
  tæller som 0 kr. og ikke som "mangler". Det svarer til rapportens total.
- Kassedifferencen −70,00 accepteres. Negative beløb i alle andre felter afvises (V9).
- Aftenen afsluttes ikke endnu. Den bruges i V5 og V8.

### V4 · To events på samme dato – night report 3 (Å-14, US-16)

Shift manageren registrerer 2026-01-17:

| Felt | Værdi |
| --- | --- |
| Entré | 24.520,00 |
| Indebar | 51.425,25 |
| Udebar | 11.485,00 |
| Garderobe | 5.820,00 |
| Kasseopgørelse | 95,00 · 835,00 · 1.196,00 |

Forventet: Omsætning i alt er **93.250,25 kr.**, og ørerne bevares. Begge events står på samme
åbningsdag og deler tallene, og dagen tælles kun én gang i oversigter. Night reporten skrives ikke
(bruges i V7).

### V5 · Udgifter, fordeling og resultat (US-20, US-07, US-01, US-02, FR-018, FR-020, FR-037, SC-005)

1. **Booker:** DJ-honorar 8.000,00 kr. på 2026-01-03 (DJ Alfa).
2. **Booker:** Hotel 1.500,00 kr. fordelt på 2026-01-02 og 2026-01-03. Det giver to udgifter på
   750,00 kr. med samme `allocationGroupId`.
3. **Booker** vælger kategorien Personale. Den kan ikke vælges, og API'et svarer `403`, fordi
   bookeren kun registrerer artistudgifter.
4. **Manager:** Personale 12.000,00 kr. på 2026-01-03.
5. **Manager:** Fast udgift Husleje 60.000,00 kr. for 2026-01.
   `GET /fixed-costs?month=2026-01` giver `"openingDayCount": 4` og `"sharePerDayOre": 1500000`.

Forventet resultat for 2026-01-03 (manager, **Aftener → 3. januar → Resultat**):

| Post | Beløb (kr.) |
| --- | ---: |
| Entré + indebar + udebar (lukket) + garderobe | 22.420,00 + 44.690,00 + 0,00 + 5.940,00 |
| **Omsætning i alt** | **73.050,00** |
| DJ-honorar + hotel + personale | 8.000,00 + 750,00 + 12.000,00 |
| **Aftenens udgifter** | **20.750,00** |
| **Dækningsbidrag** | **52.300,00** |
| Andel af faste udgifter (60.000,00 / 4) | 15.000,00 |
| **Fuldt resultat** | **37.300,00** |

Posterne summer præcist (0 kr. i afvigelse), og resultatet er ikke foreløbigt.

**Trin 6 – shift manager:** Opret 2026-01-24 (lørdag, Klubaften, Crew B). Det er tilladt, fordi
datoen ikke ligger efter driftsdatoen (antagelse fra clarify Q2). Januar har nu fem åbningsdage, så
andelen bliver 12.000,00 kr., og det fulde resultat for 2026-01-03 bliver **40.300,00 kr.**
Ændringen står i aftenens historik.

Afrundingsreglen (en udgift fordelt på flere dage) dækkes af enhedstest, fx 100,00 kr. på tre dage =
33,34 + 33,33 + 33,33.

### V6 · Ledelsesdashboard (US-03, US-11, FR-021, FR-022)

Gør først 2026-01-24 til en tabsdag:

- **Shift manager:** entré 4.000,00 · indebar 6.500,00 · udebar lukket · garderobe 700,00
  (omsætning 11.200,00).
- **Manager:** Personale 9.000,00. Det giver dækningsbidrag 2.200,00 og fuldt resultat −9.800,00.

Manageren åbner **Dashboard** for perioden 2026-01-01 – 2026-01-31:

| KPI / total | Forventet |
| --- | --- |
| Åbningsdage | 5. 2026-01-02 har ingen indtægter og vises med "mangler". |
| Omsætning | 255.282,25 kr. |
| Aftenens udgifter | 30.500,00 kr. (inkl. 750,00 kr. hotel på 2026-01-02) |
| Dækningsbidrag | 224.782,25 kr. |
| Andel af faste udgifter | 60.000,00 kr. (præcis månedens faste udgifter) |
| Fuldt resultat | 164.782,25 kr. |
| Tabsdage | 1: 2026-01-24, markeret med tekst og ikon – ikke kun med farve |

- Totalerne følger reglen for periodens totaler i [data-model.md](data-model.md) og er markeret som
  foreløbige: 2026-01-02 mangler indtægter, 2026-01-17 og 2026-01-30 mangler personaleudgift, og
  2026-01-30 mangler garderobe.
- KPI-kort, søjlediagram (omsætning fordelt på entré, bar og garderobe mod udgifter pr. åbningsdag),
  linjegraf og tabel viser de samme tal, fordi de kommer fra ét kald (`GET /reports/period`).
- Barsalg for 2026-01-30: 44.507,00 + 7.225,00 = 51.732,00 kr., 86,22 kr. pr. betalende gæst og
  76,64 kr. pr. gæst. For 2026-01-17 står barsalg pr. gæst som "mangler", fordi gæstetal mangler.
- Filteret eventtype "Early event" viser kun 2026-01-17. Filteret arrangør Crew A viser 2026-01-02,
  2026-01-03 og 2026-01-30.

### V7 · Søgning, aftenvisning og nøgletal (US-21, US-22, US-23, US-24, SC-011)

Som booker:

- **Aftener**, søg på arrangør Crew A: 2026-01-30, 2026-01-03 og 2026-01-02 vises i én søgning,
  nyeste først (SC-011).
- Opret arrangøren Crew C og søg på den: "Ingen aftener fundet".
- Åbn 2026-01-30: lineup, arrangør, stemning, problemer, gæstetal og indtægter fra entré og bar står
  samme sted. Åbn 2026-01-17: "Night report mangler".
- Åbn DJ Beta: nøgletallene står med teksten "bygger på én aften".
- **Sammenlign** lørdage i januar: 2026-01-03, 2026-01-17 og 2026-01-24 står side om side med
  gæstetal, entré, barsalg og barsalg pr. gæst ("mangler", hvor gæstetal ikke er registreret).
- Bookeren ser ikke resultat, faste udgifter, personaleudgifter eller kasseopgørelse (V1 og
  [contracts/README.md](contracts/README.md)).

### V8 · Afslutning, rettelser og historik (US-17, US-18, US-06, SC-008)

1. Shift manageren prøver at afslutte 2026-01-03. API'et svarer `409`, og skærmen viser, at
   gæstetal og night report mangler.
2. Shift manageren udfylder gæster 520 · 35 · 20 · 8 og night reporten (stemning 4 og forløb) og
   retter entré fra 22.420,00 til 22.520,00. Manageren ser omsætningen 73.150,00 med det samme.
3. **Afslut aften** lykkes. Aftenen står som afsluttet med bruger og tidspunkt.
4. Shift manageren prøver at rette indebaren: `403`, fordi kun manageren må rette en afsluttet aften
   (Å-04).
5. Manageren retter garderoben fra 5.940,00 til 6.000,00. Omsætningen er nu 73.210,00 kr., og det
   fulde resultat er 40.460,00 kr.
6. Manageren åbner **Historik** for 2026-01-03. Hver registrering står med bruger og tidspunkt.
   Rettelserne viser gammel og ny værdi (22.420,00 → 22.520,00 af `shift1` og 5.940,00 → 6.000,00 af
   manageren), og oprettelsen af 2026-01-24 står som en ændring, der påvirker andelen af faste
   udgifter.

### V9 · Validering (US-14, US-15, FR-015, SC-006)

Som shift manager på 2026-01-24 (stadig planlagt):

| Input | Forventet |
| --- | --- |
| Entré `{"status":"registered","amountOre":-10000}` | `422` med feltfejl |
| Entré `"amountOre": 12.5` | `422` |
| Entré `"amountOre": "abc"` | `422` |
| Garderobe `{"status":"missing"}` uden begrundelse | `422` |
| Betalende gæster `3.5` eller `-1` | `422` |
| Stemning `6` | `422` |
| Kassedifference `-7000` | `200` (det eneste felt, der må være negativt) |
| `POST /opening-days` med datoen 2026-01-03 igen | `409` |
| Entré registreres igen på samme aften | Den eksisterende registrering opdateres. Der kommer ingen ny række. |
| Brugerfladen: "1.234,567" i et beløbsfelt | Feltfejl, før der sendes |
| Brugerfladen: "1.234,56" | Gemmes som `123456` |

Alle ugyldige værdier og dobbeltregistreringer afvises (SC-006).

### V10 · Planlægning og retvisende sammenligning (US-19, US-25, US-04, US-12, FR-028)

1. Bookeren opretter den kommende aften 2027-01-08 (fredag) med Klubaften, den eksisterende arrangør
   Crew A valgt på listen, lineup DJ Alfa og en entrépris. Aldersgrænsen foreslås til 21.
2. Shift manageren kan ikke se eller registrere på 2027-01-08, før datoen er nået (`403`).
3. Shift manageren åbner night reporten for 2026-01-24: event og arrangør er udfyldt på forhånd.
4. Bookeren markerer 2026-01-02 som "Skoleferie". Markeringen vises i oversigter og søgninger.
5. **Sammenlign** fredage i januar: uden filter vises 2026-01-02 og 2026-01-30. Med "Udelad særlige
   forhold" vises kun 2026-01-30.
6. Manageren sammenligner lørdage **før og efter** (før: 2026-01-01 – 2026-01-10, efter:
   2026-01-11 – 2026-01-31): før er der én aften (2026-01-03), efter to (2026-01-17 og 2026-01-24),
   hver med gennemsnitligt gæstetal, gennemsnitlig omsætning fra entré og bar og den entrépris, der
   gjaldt.
7. Manageren åbner **Bemanding** for lørdage i januar: 2026-01-24 har personaleudgift 9.000,00 kr.
   og personaleandel 80,4 % (9.000,00 / 11.200,00).

### V11 · Could-funktioner (US-08, US-09, US-10, US-13)

1. Manageren opretter kategorien "Varekøb bar" (gruppe bar) og registrerer 15.000,00 kr. på
   2026-01-17. Barens resultat for 2026-01-17 er 62.910,25 − 15.000,00 = **47.910,25 kr.**
   2026-01-03 har ingen barudgifter og viser "Barudgifter mangler".
2. Manageren prøver at slette "Varekøb bar": `409` "Kategorien er brugt og kan kun skjules".
   Kategorien skjules i stedet. Den kan ikke vælges til nye udgifter, og 2026-01-17 viser stadig
   udgiften.
3. Manageren sætter målet "lørdag, betalende gæster 550". Dashboardet markerer 2026-01-03 (520
   betalende) som under mål. Fjernes alle mål, markeres ingen aftener.
4. **Dashboard → Eksportér måned** for 2026-01 giver `natklubben-2026-01.csv`. Filen åbner korrekt i
   dansk Excel (æøå, decimalkomma, semikolon) med én linje pr. åbningsdag og en totallinje.
   Totallinjen svarer til dashboardets totaler for januar, og kolonnerne for indtægter, udgifter og
   andel af faste udgifter summer præcist til totallinjen.

### V12 · Genstart og database nede (NF-09, SC-009, constitution V)

```bash
docker compose restart app            # alle tal findes stadig
docker compose down                   # uden -v
docker compose up -d                  # alle tal findes stadig (volumet pgdata)
docker compose stop db
```

- Mens databasen er stoppet, viser brugerfladen "Databasen svarer ikke lige nu. Prøv igen om lidt."
  API'et svarer `503` med `application/problem+json` og ingen stacktrace.
- `docker compose start db`: systemet virker igen uden genstart af appen.

### V13 · Backup og gendannelse (SC-009, research R-17)

Backup (filen skrives inde i containeren og kopieres ud, så PowerShell ikke ødelægger de binære
data):

```bash
mkdir -p backups              # PowerShell: New-Item -ItemType Directory -Force backups
docker compose exec db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc -f /tmp/natklub.dump "$POSTGRES_DB"'
docker compose cp db:/tmp/natklub.dump ./backups/natklub.dump
```

Bevis for gendannelse: opret åbningsdagen 2026-01-31 efter backuppen, og gendan derefter:

```bash
docker compose stop app
docker compose cp ./backups/natklub.dump db:/tmp/natklub.dump
docker compose exec db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists /tmp/natklub.dump'
docker compose start app
```

Forventet: 2026-01-31 findes ikke længere, og resultatet for 2026-01-03 er uændret (40.460,00 kr.).
Datoen for den afprøvede gendannelse noteres i driftsdokumentationen. `backups/` er git-ignoreret,
fordi filen indeholder klubbens tal.

## 7. Automatiske test

```bash
npm ci
npm run lint            # ESLint, inkl. lagreglerne (research R-10)
npm run typecheck       # tsc --noEmit
npm test                # Vitest: enheds- og integrationstest (Testcontainers kræver kørende Docker)
npm run test:contract   # genereret OpenAPI = contracts/openapi.yaml
npm run test:e2e        # Playwright mod compose-stakken (start den først)
npm run perf            # 156 aftener; resultat og periode under 2 sekunder (SC-003)
```

Resultaterne gemmes i `test-results/` (JUnit-XML og Playwright-rapport) som dokumentation.

| Krav | Bevis |
| --- | --- |
| SC-002, SC-004 | Brugertest med stopur, én testperson pr. rolle (manuel) |
| SC-003 | `npm run perf` |
| SC-005 | Integrationstest med mindst 10 testaftener med kendte tal, inkl. V2–V6 |
| SC-006 | Valideringstest med tilfældene fra V9 |
| SC-007 | Adgangsmatrix-test: alle operationer × anonym og tre roller ud fra `x-roles` |
| SC-008 | Historiktest: hver ændring giver en historikpost med bruger, tidspunkt og gammel/ny værdi |
| SC-009 | V12 og V13 (manuel, dokumenteret) |
| Acceptkriterier (US1–US8) | Integrationstest pr. scenarie i spec'en; E2E-test i CI for V1, V2, V5–V8 og V10 |

## 8. Klar til drift

- [ ] Alle acceptkriterier for P1 er testet og bestået, og der er 0 åbne fejl (SC-010).
- [ ] OWASP Top 10-gennemgangen er dokumenteret i `docs/security-review.md` med 0 åbne fund.
- [ ] `COOKIE_SECURE=true`, og appen kører bag en HTTPS-reverse proxy.
- [ ] `APP_ORIGIN` er sat til den offentlige `https://`-adresse.
- [ ] `git check-ignore .env` udskriver `.env`, og der er ingen hemmeligheder i `docker-compose.yml`
      eller i git-historikken.
- [ ] Gendannelse fra backup er afprøvet (V13), og datoen er noteret.
- [ ] Den første managers adgangskode er skiftet.
- [ ] Testresultaterne ligger i `test-results/`.
