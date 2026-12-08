# Implementation Plan: Resultat pr. åbningsdag for Natklubben

**Branch**: `001-resultat-pr-aften` | **Date**: 2026-12-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature-specifikationen i `specs/001-resultat-pr-aften/spec.md`

## Summary

Natklubben kan i dag ikke se, hvilke åbningsdage der giver overskud. Systemet samler aftenens
indtægter (entré, indebar, udebar, garderobe), gæstetal, kasseopgørelse, night report og udgifter ét
sted. Det beregner dækningsbidrag og fuldt resultat (med en ligelig andel af månedens faste
udgifter) side om side samme nat og viser dem pr. aften og i et ledelsesdashboard. Bookeren kan søge
i og sammenligne tidligere aftener.

Teknisk er løsningen én Next.js-app (App Router, TypeScript). REST API'et er bygget med Hono og
@hono/zod-openapi i en Route Handler, så OpenAPI 3.1 og Swagger UI genereres fra de samme
Zod-skemaer, som validerer requests. Backend har tre lag (controller → service → repository), og kun
repositories bruger Drizzle mod PostgreSQL. Brugerfladen (shadcn/ui, Tailwind, EvilCharts) henter kun
data via REST API'et. Det hele kører i Docker Compose med to services: `app` og `db`.

Beslutningerne og begrundelserne står i [research.md](research.md), datamodellen i
[data-model.md](data-model.md), API'et i [contracts/](contracts/) og valideringen i
[quickstart.md](quickstart.md).

## Technical Context

**Language/Version**: TypeScript i strict mode på Node.js 24 LTS

**Primary Dependencies**: Next.js 16 (App Router, `output: 'standalone'`) og React 19 · Hono,
@hono/zod-openapi og @hono/swagger-ui · Zod 4 og drizzle-zod · Drizzle ORM, drizzle-kit og
postgres.js · @node-rs/argon2 · TanStack Query, openapi-fetch og openapi-typescript · shadcn/ui,
Tailwind CSS 4 og EvilCharts med Recharts som grafmotor

**Storage**: PostgreSQL 17 (`postgres:17-alpine`) i containeren `db` med det navngivne volume
`pgdata`. SQL-migrationer ligger i `drizzle/` og køres ved opstart.

**Testing**: Vitest (enhedstest og integrationstest via `app.request()` mod PostgreSQL i
Testcontainers), adgangsmatrix-test, kontrakttest, Playwright E2E, ydelsesscript og GitHub Actions
(research R-15)

**Target Platform**: Linux-containere via Docker Compose (`node:24-alpine` og `postgres:17-alpine`).
I drift kører appen bag en HTTPS-reverse proxy på en lille Linux-VM i EU eller på klubbens egen
maskine. Shift manageren bruger telefon, og manager og booker bruger computer, alle med en nyere
browser.

**Project Type**: Webapplikation – ét fullstack-projekt (Next.js) med brugerflade og REST API

**Performance Goals**: En åbningsdags resultat vises på under 2 sekunder med ca. 156 åbningsdage
(NF-05, SC-003). En hel aften registreres på højst 10 minutter (NF-04, SC-002).

**Constraints**: Beløb som heltal i øre, aldrig flydende tal · "mangler" vises aldrig som 0 · al
adgangskontrol i backend · hemmeligheder kun i `.env` · kun appens port udadtil · driftsdatoen
beregnes eksplicit i Europe/Copenhagen · dansk brugerflade · anonyme testdata · ingen integrationer
i v1 (Å-18)

**Scale/Scope**: Ca. 156 åbningsdage om året, 3 roller og under 20 brugere · 8 user stories, der
dækker de 25 US i systemkravet · 54 API-operationer · ca. 15 skærme · ca. 10.000 historikposter om
året

Der er ingen `NEEDS CLARIFICATION` i Technical Context. Åbne punkter og antagelser står i research
R-18.

## Arkitekturoverblik

```mermaid
flowchart LR
  subgraph browser["Browser (telefon eller computer)"]
    UI["Præsentation<br/>React-sider med shadcn/ui og EvilCharts<br/>TanStack Query + openapi-fetch"]
  end
  subgraph app["Container: app (Next.js standalone, port 3000)"]
    PX["proxy.ts<br/>uden session → /login"]
    C["Controller<br/>src/app/api/[[...route]]<br/>Hono + zod-openapi"]
    S["Forretningslogik<br/>src/server/services"]
    R["Data<br/>src/server/repositories<br/>Drizzle"]
  end
  subgraph db["Container: db (PostgreSQL 17)"]
    PG[("volume pgdata")]
  end
  UI -- "REST/JSON, cookie session" --> C
  UI -. "sidevisning" .-> PX
  C --> S --> R --> PG
```

| Lag (constitution II) | Mapper | Ansvar | Må kalde |
| --- | --- | --- | --- |
| Præsentation: brugerflade | `src/app/(app)`, `src/components`, `src/lib` | Sider og komponenter. Henter og ændrer data via REST med den typede klient. | REST API'et |
| Præsentation: API-grænse (controller) | `src/app/api/[[...route]]` | Ruter, validering af input (Zod), roller (`x-roles`), statuskoder og `problem+json` | Services |
| Forretningslogik | `src/server/services` | Regler, scope (driftsdato og status), beregninger, transaktioner og historik | Repositories |
| Data | `src/server/repositories`, `src/server/db` | Det eneste sted med Drizzle og SQL | PostgreSQL |

Retningen håndhæves med `import 'server-only'` i alle filer under `src/server` og med
ESLint-reglen `no-restricted-imports` (research R-10).

**Et request trin for trin** – shift manageren gemmer entréen for 2026-01-30:

1. **Brugerflade:** Shift manageren skriver "26.050,00" i Entré og trykker Gem. Komponenten omregner
   til `2605000` øre og kalder `PUT /api/v1/opening-days/2026-01-30/revenues/entrance` med
   `{"status":"registered","amountOre":2605000}` via openapi-fetch. Browseren sender cookien
   `session` og headeren `Origin`.
2. **Next.js:** Kaldet rammer catch-all-ruten `src/app/api/[[...route]]/route.ts`, som giver det
   videre til Hono-appen med `handle()`.
3. **Middleware:** `secureHeaders()`, `csrf()` (tjekker `Origin`), session (slår hashen af tokenet
   op via auth-servicen), `requireAuth` (ellers `401`) og `requireRole` med manager og shift manager
   (ellers `403`).
4. **Validering:** zod-openapi validerer stien (`date`, `source`) og body (discriminated union på
   `status`). Fejl giver `422` med en feltliste.
5. **Controller:** kalder `registrationService.setRevenue(user, date, source, input)`. Controlleren
   kender hverken SQL eller forretningsregler.
6. **Service:** beregner driftsdatoen og tjekker scope: aftenen findes (ellers `404`), er planlagt og
   ligger ikke efter driftsdatoen (ellers `403`). I én transaktion gemmer
   `revenueRepository.upsert()` indtægten, og `auditRepository.insert()` gemmer historikposten med
   gammel og ny værdi.
7. **Svar:** `200` med indtægten som JSON. TanStack Query henter `revenues` og `completeness` igen,
   så skærmen viser den nye total og "hvad mangler" – begge beregnet af serveren.

**Integrationsgrænse:** Første version henter ingen data fra kasse, betalingsterminaler, bank eller
regnskab (Å-18). En senere import, fx af kassens dagsrapport, tilføjes som en ny controller og en
import-service, der kalder den eksisterende registreringsservice. Validering, historik og beregning
genbruges, og hverken brugerfladen eller tabellerne skal ændres. Månedsudtrækket (CSV, US-10) er
grænsen ud mod månedsregnskabet.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princip | Planens svar | Før design | Efter design |
| --- | --- | :-: | :-: |
| **I. Problemet styrer løsningen** | Alle 54 operationer har `x-requirements` (US/FR/NF). Leveranceplanen tager P1 før P2 og P3. Intet fra Won't-listen bygges (ingen kasse, betaling, booking, vagtplan, bogføring eller automatisk import). Å-punkterne står som skrevne antagelser i spec'en. | ⚠️ | ⚠️ |
| **II. 3-lag og dokumenteret REST API** | Brugerflade → controller → service → repository → PostgreSQL, håndhævet med `server-only` og ESLint. Ressource-URL'er under `/api/v1` med korrekte metoder og statuskoder. OpenAPI genereres af koden, og kontrakttesten holder den lig [contracts/openapi.yaml](contracts/openapi.yaml). | ✅ | ✅ |
| **III. Korrekte og sporbare tal** | Øre som `bigint`, og `null` betyder "mangler" – aldrig 0. Zod og `CHECK` afviser negative beløb, tekst og decimaltal i gæstetal. `UNIQUE` på dato og på kilde pr. aften. `audit_log` er append-only (trigger). Brugte kategorier kan kun skjules (`RESTRICT`). Kun antal gæster gemmes. Periodens totaler er defineret entydigt i datamodellen. | ✅ | ✅ |
| **IV. Sikkerhed og rollebaseret adgang** | `requireAuth` på alt undtagen login, også `/openapi.json` og `/docs`. Roller pr. rute (`x-roles`) og scope i services ([contracts/README.md](contracts/README.md)). `401` og `403` er adskilt. Argon2id. `.env` med `${VAR:?}` og `.env.example`. OWASP Top 10-gennemgang før drift. | ✅ | ✅ |
| **V. Klar til produktion** | `docker compose up --build` på en ren maskine. Volumet `pgdata`. Backup og gendannelse afprøves (quickstart V13). Hvert P1-acceptkriterie får mindst én automatiseret test, og CI kører alle test før merge. `503` med dansk tekst og ingen stacktrace. Testresultater gemmes i `test-results/`. | ✅ | ✅ |
| **VI. Enkelhed og brugervenlighed** | Én app og to containere. Ingen cache, kø eller høj tilgængelighed. Hver ny teknologi er begrundet i research.md. Registreringen er mobile-first. Ydelsestest med 156 aftener. Dansk brugerflade med begreberne fra systemkravet. | ✅ | ✅ |
| **Tekniske rammer og afgrænsning** | Databasevalget er begrundet ud fra data og brug (R-04). Kun appens port er åben. En aften registreres på sin startdato (driftsdato). Integrationsgrænsen er beskrevet ovenfor. Testdata er anonyme (fx Crew A og DJ Alfa). | ✅ | ✅ |
| **Arbejdsgang og kvalitetsporte** | Constitution Check før og efter design (denne tabel). Feature-branch og pull request med test i CI. Prompts gemmes løbende til rapporten. BPMN uden Lean-farver. | ⚠️ | ✅ |

- ⚠️ **I:** Å-punkterne står som skrevne antagelser i stedet for `[NEEDS CLARIFICATION]`-markører.
  Afvigelsen er begrundet under Complexity Tracking. Forslag: en PATCH af constitution, så en skreven
  antagelse med Å-nummer er nok.
- ✅ **Arbejdsgang:** Før design stod git på `main`. Branchen `001-resultat-pr-aften` er nu oprettet,
  og arbejdet sker på den.
- **VI, bemærkning:** Night reports skrives i dag på engelsk, men brugerfladen er dansk (R-18).
  Fritekstfelter accepterer alle sprog.

**Gate-resultat:** Bestået før og efter design. Der er én begrundet afvigelse (princip I, se
Complexity Tracking).

## Project Structure

### Documentation (this feature)

```text
specs/001-resultat-pr-aften/
├── spec.md              # feature-specifikationen
├── plan.md              # denne fil
├── research.md          # fase 0: beslutninger R-01–R-18
├── data-model.md        # fase 1: tabeller, tilstande, beregninger og validering
├── quickstart.md        # fase 1: opstart og valideringsscenarier V1–V13
├── contracts/
│   ├── openapi.yaml     # fase 1: REST API'et (54 operationer)
│   └── README.md        # rolle- og adgangsmatrix
├── checklists/
│   └── requirements.md  # kvalitetstjek af spec'en
└── tasks.md             # fase 2: opgaveliste fra /speckit-tasks (154 opgaver)
```

### Source Code (repository root)

```text
.
├── .dockerignore                # _resources/, specs/, .specify/, .claude/, .agents/, .git, .env, backups/
├── .env.example                 # alle variabler uden rigtige værdier
├── .gitignore                   # suppleres med .next/, backups/, test-results/, playwright-report/ og *.jar
├── .github/workflows/ci.yml     # jobs: test (lint, typecheck, test, kontrakttest) og e2e (compose + Playwright)
├── Dockerfile                   # multi-stage: deps → build → runner (node:24-alpine, ikke-root)
├── docker-compose.yml           # app + db, volume pgdata, kun appens port udadtil
├── README.md                    # kort om start, test og backup (henviser til quickstart)
├── drizzle.config.ts
├── drizzle/                     # genererede SQL-migrationer (committes)
├── eslint.config.mjs            # no-restricted-imports = lagreglerne (R-10)
├── next.config.ts               # output: 'standalone' og sikkerhedsheadere (CSP)
├── package.json
├── playwright.config.ts
├── vitest.config.ts             # alias: server-only → tomt modul
├── docs/
│   ├── security-review.md       # OWASP Top 10-gennemgang (før drift)
│   ├── testresultater.md        # quickstart V1–V13, ydelse og gendannelse (SC-009)
│   └── brugertest.md            # én testperson pr. rolle (SC-002, SC-004)
├── scripts/
│   ├── backup.sh, backup.ps1
│   ├── restore.sh, restore.ps1
│   ├── gen-api-types.ts         # OpenAPI → src/lib/api/schema.d.ts
│   └── perf.ts                  # 156 aftener og målinger (SC-003)
├── src/
│   ├── instrumentation.ts       # migrationer og første manager ved opstart
│   ├── proxy.ts                 # uden session-cookie → /login (kun brugeroplevelse)
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── login/               # den eneste offentlige side
│   │   ├── (app)/               # PRÆSENTATION: sider bag login (client components)
│   │   │   ├── layout.tsx       # navigation efter rolle
│   │   │   ├── page.tsx         # sender videre efter rolle
│   │   │   ├── skift-adgangskode/
│   │   │   ├── dashboard/       # manager: KPI-kort, grafer, tabel, filtre og CSV
│   │   │   ├── aftener/         # søg og list (US-21)
│   │   │   │   ├── ny/          # opret aften (US-19)
│   │   │   │   └── [dato]/      # tal og night report (US-22), resultat for manager
│   │   │   │       ├── registrering/   # indtægter, gæster, kasse, night report, afslut
│   │   │   │       ├── udgifter/       # US-20, US-07
│   │   │   │       └── historik/       # US-06
│   │   │   ├── sammenlign/      # US-24, US-04, US-12
│   │   │   ├── arrangorer/      # liste og nøgletal (US-23)
│   │   │   ├── djs/             # liste og nøgletal (US-23)
│   │   │   ├── faste-udgifter/  # FR-037
│   │   │   └── indstillinger/   # brugere, kategorier og mål (US-05, US-08, US-09)
│   │   └── api/[[...route]]/    # CONTROLLER: REST API'et (Hono)
│   │       ├── route.ts         # handle(app), runtime = 'nodejs'
│   │       ├── _hono.ts         # OpenAPIHono, basePath, middleware, /v1/openapi.json og /v1/docs
│   │       ├── _middleware/     # session, requireAuth, requireRole, defineRoute, fejl → problem+json
│   │       ├── _schemas/        # API-skemaer afledt af drizzle-zod
│   │       └── _controllers/    # én fil pr. tag: auth, users, opening-days, registration, ...
│   ├── server/                  # kun server: alle filer starter med import 'server-only'
│   │   ├── services/            # FORRETNINGSLOGIK: regler, scope, transaktioner og historik
│   │   │   └── calc/            # rene beregningsfunktioner: omsætning, fordeling, nøgletal
│   │   ├── repositories/        # DATA: det eneste sted med Drizzle
│   │   ├── db/                  # schema/ (én fil pr. område + index.ts), client.ts, migrate.ts og seed.ts
│   │   └── auth/                # Argon2id, tokens og hash af tokens
│   ├── lib/                     # delt kode uden server-afhængigheder
│   │   ├── api/                 # openapi-fetch-klient og genererede typer
│   │   ├── money.ts             # kroner ↔ øre og da-DK-format
│   │   ├── opening-day.ts       # forslag til aldersgrænse ud fra ugedagen
│   │   ├── guest-categories.ts  # definitioner af gæstekategorierne (Å-06)
│   │   └── driftsdato.ts        # dato i Europe/Copenhagen minus 8 timer
│   └── components/
│       ├── ui/                  # shadcn/ui
│       ├── charts/              # dashboardets grafer (EvilCharts)
│       ├── day/                 # paneler på aftensiden: resultat, night report og særlige forhold
│       ├── registration/        # sektioner på registreringssiden: gæster, kasse, night report og hvad mangler
│       └── forms/               # beløbsfelt og formular til åbningsdag
└── tests/
    ├── unit/                    # beregninger, fordeling, beløbsparser og driftsdato
    ├── integration/             # API via app.request() og Testcontainers, adgangsmatrix og historik
    ├── contract/                # genereret OpenAPI ↔ contracts/openapi.yaml
    ├── support/                 # Testcontainers-opsætning, API-hjælper og fixtures
    └── e2e/                     # Playwright: quickstart-forløb pr. story; e2e/support/api.ts opretter testdata via REST API'et
```

**Structure Decision**: Ét Next.js-projekt i roden af repoet. Brugerflade og API deler build og
container, mens lagene er adskilt logisk med mapper, `server-only` og ESLint-regler (research R-01
og R-10). Analyse- og casemateriale bliver i `_resources/` og kommer ikke med i Docker-imaget.

### Leveranceplan

Rækkefølgen følger constitution I (Must før Should og Could). Hvert trin afsluttes med de
quickstart-scenarier, der beviser det.

| Trin | Indhold | User stories | Bevis |
| --- | --- | --- | --- |
| 0. Fundament | Next.js-projekt, Dockerfile og compose, Drizzle-skema, migrationer og seed, lagregler, Hono med OpenAPI, fejlformat og `defineRoute`, historik fra første skrivning, CI | – | `docker compose up`, kontrakttest |
| 1. Adgang | Login, sessioner, brugere, roller og scope | US-05 | V1 |
| 2. Registrering | Åbningsdage og events (grundlæggende), indtægter, gæstetal, kasseopgørelse og night report | US-14, US-15, US-16 | V2–V4 |
| 3. Udgifter | Kategorier, udgifter, fordeling over flere aftener og faste udgifter | US-20, US-07 | V5 |
| 4. Resultat | Resultatberegning, resultatvisning og dashboard | US-01, US-02, US-03, US-11 | V5, V6 |
| 5. Søgning | Søgning, aftenvisning, nøgletal og sammenligning | US-21, US-22, US-23, US-24 | V7 |
| 6. Sporbarhed (P2) | Hvad mangler, afslutning, rettelser og historikvisning | US-17, US-18, US-06 | V8, V9 |
| 7. Planlægning (P2) | Kommende aftener med lineup, særlige forhold, før/efter og bemanding | US-19, US-25, US-04, US-12 | V10 |
| 8. Udvidet styring (P3) | Kategoristyring, mål, månedsudtræk og barens resultat | US-08, US-09, US-10, US-13 | V11 |
| 9. Klar til drift | OWASP-gennemgang, ydelsestest, backup og gendannelse, brugertest | NF-04–NF-11 | V12, V13, quickstart afsnit 8 |

- Historikken skrives fra den første registrering, fordi sporingen er et Must-krav (NF-03), selv om
  historikvisningen (US-06) er P2.
- Afslutningen af en aften (US-17) kommer i trin 6. Indtil da springes "Afslut aften" i V2 over.

## Complexity Tracking

| Afvigelse | Hvorfor | Enklere alternativ fravalgt, fordi |
| --- | --- | --- |
| Å-punkterne står som skrevne antagelser i spec'ens Assumptions og ikke som `[NEEDS CLARIFICATION]`-markører (constitution I) | Spec-skabelonen tillader højst 3 markører, og systemkravet har 19 Å-punkter. Hver antagelse har sit Å-nummer og skal bekræftes med Natklubben, før den pågældende del betragtes som færdig. | 19 markører ville stoppe `/speckit-plan`, som ikke må fortsætte med uafklarede punkter. Kun 3 markører ville skjule de øvrige 16 punkter. |
