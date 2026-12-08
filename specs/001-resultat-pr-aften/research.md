# Research: Resultat pr. åbningsdag for Natklubben

**Fase**: 0 (`/speckit-plan`) · **Dato**: 2026-12-07 · **Spec**: [spec.md](spec.md) · **Plan**: [plan.md](plan.md)

Hver beslutning har formatet **Beslutning · Begrundelse · Alternativer**. Teknologivalget (R-01–R-05
og R-11) er truffet af gruppen under planlægningen. De øvrige beslutninger er afledt af spec'en,
constitution og gruppens valg. Der er ingen `NEEDS CLARIFICATION` tilbage i Technical Context.

---

## R-01 Applikationsform: én Next.js-app

- **Beslutning:** Brugerflade og REST API ligger i samme Next.js-app (App Router, TypeScript i
  strict mode). Der er én container til appen og én til PostgreSQL.
- **Begrundelse:** Ét sprog fra database til skærm og én build gør `docker compose up` enkelt
  (constitution V og VI). Lagdelingen sikres logisk med mapper, `server-only` og lint-regler (R-10)
  – ikke med separate deployables.
- **Alternativer:** Separat backend (fx FastAPI, NestJS eller ASP.NET) og SPA: to builds og flere
  containere – fravalgt af gruppen. Server Actions: ikke REST og ingen OpenAPI – strider mod
  constitution II.

## R-02 REST API: Hono + @hono/zod-openapi i en Route Handler

- **Beslutning:** Hele API'et er én Hono-app med `basePath('/api')`, monteret i catch-all-ruten
  `src/app/api/[[...route]]/route.ts` med adapteren `handle()` fra `hono/vercel` og
  `export const runtime = 'nodejs'`. Ruter defineres med `createRoute()`. OpenAPI 3.1-dokumentet
  genereres med `app.getOpenAPI31Document()` og serveres på `/api/v1/openapi.json`. Swagger UI
  (`@hono/swagger-ui`) ligger på `/api/v1/docs`. Begge kræver login (constitution IV). API'et er
  versioneret med `/api/v1`.
- **Begrundelse:** Det samme Zod-skema validerer requestet og beskriver det i OpenAPI, så
  dokumentation og implementering ikke kan glide fra hinanden (constitution II). Hono-appen kan
  testes med `app.request()` uden at starte en server (R-15).
- **Alternativer:** Next.js' egne route-filer med håndskrevet OpenAPI eller JSDoc
  (next-swagger-doc): dokumentationen driver fra koden. tRPC eller Hono RPC alene: ikke
  dokumenteret REST.

## R-03 Validering: Zod + drizzle-zod

- **Beslutning:** Zod 4 bruges til al inputvalidering på serveren. drizzle-zod genererer
  basisskemaer ud fra tabellerne med `createSchemaFactory({ zodInstance: z })`, hvor `z` kommer fra
  `@hono/zod-openapi`, så skemaerne kan få `.openapi()`-metadata. API-skemaer afledes med
  `.pick()`, `.omit()` og `.extend()`. Tabeller eksponeres aldrig 1:1 (fx `password_hash`).
  Valideringsfejl giver `422 application/problem+json` med en feltliste via en fælles `defaultHook`.
  Indtægtsinput er en discriminated union på `status` (`registered`, `closed`, `missing`).
- **Begrundelse:** Constitution III kræver validering på serveren. Ét skema pr. tabel som kilde
  mindsker dobbeltarbejde.
- **Alternativer:** Kun validering i brugerfladen (utilstrækkeligt). class-validator (passer ikke
  til Hono og Drizzle).

## R-04 Database: PostgreSQL 17 (relationel)

- **Beslutning:** PostgreSQL 17 (officielt image `postgres:17-alpine`) med data i det navngivne
  volume `pgdata`.
- **Begrundelse:** Data er stærkt relationelle (åbningsdag → events → lineup, indtægter, udgifter,
  kategorier) og skal summeres og sammenlignes på tværs af ugedag, arrangør og periode. Constraints
  håndhæver reglerne i selve databasen: unik dato, `CHECK (amount_ore >= 0)`, én indtægt pr. kilde
  pr. aften og fremmednøgler med `RESTRICT`, så brugte kategorier ikke kan slettes. Transaktioner
  sikrer, at en ændring og dens historikpost gemmes samlet. Datamængden er lille (ca. 156 aftener om
  året), så der er intet skaleringsbehov (constitution VI). PostgreSQL er source of truth for alle
  data.
- **Alternativer:** MongoDB (dokumentdatabase): svag til joins og aggregeringer på tværs og til
  referentiel integritet. SQLite: muligt ved denne datamængde, men svagere ved samtidige
  skrivninger og ved drift i en container.

## R-05 ORM og migrationer: Drizzle ORM + drizzle-kit

- **Beslutning:** Drizzle ORM med driveren `postgres` (postgres.js). Skemaet ligger i
  `src/server/db/schema/` med én fil pr. område og en `index.ts`. Migrationer genereres med `drizzle-kit generate` som SQL-filer i
  `drizzle/` og committes. De køres automatisk ved opstart i `src/instrumentation.ts` (`register()`,
  kun i Node.js-runtime) med `drizzle-orm/postgres-js/migrator`. Fejler en migration, starter appen
  ikke.
- **Begrundelse:** Typesikre forespørgsler tæt på SQL, som er lette at forklare. SQL-migrationerne
  kan læses og gennemgås. Kørsel i `instrumentation.ts` kræver hverken en ekstra container eller
  drizzle-kit i produktionsimaget (gruppen har valgt to services).
- **Alternativer:** Prisma (tungere, med egen klientgenerator). `drizzle-kit push` (ingen sporbar
  historik – kun til lokale forsøg). En separat migrate-service i compose (fravalgt: to services).

## R-06 Beløb, datoer og tid

- **Beslutning:**
  - Beløb gemmes og sendes som heltal i øre (`bigint` i databasen, `number` i TypeScript – sikkert
    op til 2^53). Brugerfladen viser og modtager kroner med komma (da-DK) og omregner til øre.
    Tekst og mere end to decimaler afvises.
  - En åbningsdags dato er `date` / `'YYYY-MM-DD'` uden tidszone. Tidsstempler er `timestamptz`.
  - **Driftsdato** = datoen i Europe/Copenhagen minus 8 timer, så en optælling kl. 05 hører til
    aftenen før. Den bruges som forslag i brugerfladen og til shift managerens adgang. Den beregnes
    eksplicit med `Intl.DateTimeFormat` og `timeZone: 'Europe/Copenhagen'`, så den ikke afhænger af
    maskinens tidszone (CI kører i UTC). Containeren kører desuden med `TZ=Europe/Copenhagen` for
    logs.
- **Begrundelse:** Constitution III (aldrig flydende tal). Edge case i spec'en: optællingen sker
  efter midnat. Night reports har beløb med øre (fx 51.425,25 kr.).
- **Alternativer:** `numeric(12,2)` med decimalstrenge (korrekt, men kræver mere konvertering i
  TypeScript). Float (forbudt af constitution).

## R-07 Login: egne sessioner i databasen

- **Beslutning:**
  - Login med brugernavn og adgangskode. Adgangskoden hashes med Argon2id (`@node-rs/argon2`, som
    har færdigbyggede binærer, også til Alpine/musl).
  - Ved login dannes et tilfældigt 256-bit token. Cookien `session` (HttpOnly, SameSite=Lax, Path=/
    og Secure, når `COOKIE_SECURE=true`) indeholder tokenet. Databasen gemmer kun SHA-256-hashen af
    tokenet i tabellen `sessions`.
  - Sessionen udløber efter 12 timers inaktivitet og fornyes ved brug. Logout, skift af adgangskode
    og deaktivering sletter brugerens sessioner.
  - Efter 5 fejlede login er kontoen låst i 15 minutter (`429` med `Retry-After`). Ukendt bruger og
    forkert kode giver samme fejltekst.
  - Den første manager oprettes ved opstart ud fra `INITIAL_MANAGER_USERNAME` og
    `INITIAL_MANAGER_PASSWORD`, hvis der ikke findes brugere, og skal skifte kode ved første login.
  - Adgangskoder er 12–128 tegn.
- **Begrundelse:** Kan forklares fuldt til eksamen (`401` mod `403`). Sessioner kan tilbagekaldes
  med det samme, når en medarbejder stopper (US-05). Følger OWASP Session Management Cheat Sheet.
- **Alternativer:** Auth.js med Credentials-provider (kræver JWT-sessioner, som ikke kan
  tilbagekaldes med det samme). better-auth (brugbart, men en ekstra abstraktion med egne tabeller
  og sværere at forklare). JWT i localStorage (XSS-risiko).

## R-08 Adgangskontrol: roller pr. rute og regler i services

- **Beslutning:**
  - Hver rute erklærer sine roller ét sted med en helper `defineRoute({ roles, ... })`. Den sætter
    `x-roles` i OpenAPI og tilføjer middleware: `requireAuth` (ellers `401`) og `requireRole`
    (ellers `403`).
  - Dataregler håndhæves i services:
    - Shift manager har kun adgang til åbningsdage med status `planned` og dato ≤ driftsdato.
    - Booker ser kun artistudgifter og aldrig resultat, faste udgifter, personaleudgifter,
      kasseopgørelse eller historik (antagelse Å-12).
    - Kun manager må ændre afsluttede aftener (antagelse Å-04). Bookeren må stadig markere særlige
      forhold.
  - Rolle- og scope-matrixen står i [contracts/README.md](contracts/README.md).
- **Begrundelse:** Constitution IV kræver, at rettigheder håndhæves i backend. Én kilde til
  rollerne gør adgangsmatrix-testen mulig (SC-007).
- **Alternativer:** Kun at skjule knapper i brugerfladen (utilstrækkeligt). Et policy-bibliotek
  som CASL (overkill til tre roller).

## R-09 CSRF, sikkerhedsheadere og fejl

- **Beslutning:**
  - Hono `csrf()` tjekker `Origin` på alle ændrende API-kald, og cookien er SameSite=Lax.
  - `secureHeaders()` på API'et. Sikkerhedsheadere for siderne sættes med `headers()` i
    `next.config.ts`: CSP, `frame-ancestors 'none'`, `X-Content-Type-Options` og `Referrer-Policy`.
  - En fælles `onError` returnerer `application/problem+json` uden stacktrace. Mister appen
    forbindelsen til databasen, svarer API'et `503` med "Databasen svarer ikke lige nu. Prøv igen om
    lidt."
  - Logs indeholder aldrig adgangskoder, tokens eller cookies.
- **Begrundelse:** OWASP Top 10 (A01 Broken Access Control, A05 Security Misconfiguration, A07
  Identification and Authentication Failures). Constitution IV og V.
- **Alternativer:** Token-baseret CSRF-beskyttelse (unødvendig med Origin-tjek og SameSite).

## R-10 Lagdelingen håndhæves i koden

- **Beslutning:**
  - Lagene er: præsentation (`src/app/(app)`, `src/components`, `src/lib`) → controller
    (`src/app/api`) → services (`src/server/services`) → repositories (`src/server/repositories`)
    → PostgreSQL.
  - Alle filer under `src/server` starter med `import 'server-only'`.
  - ESLint-reglen `no-restricted-imports` håndhæver:
    - Brugerfladen må ikke importere `@/server/**`.
    - Controllere må ikke importere repositories eller `drizzle-orm`.
    - Services må ikke importere `drizzle-orm` eller `@/server/db`. Det må kun repositories.
  - Repositories kan få en transaktion (`tx`) fra services.
  - I Vitest og scripts peger et alias `server-only` på et tomt modul, fordi pakken kun virker i
    Next.js' server-miljø.
- **Begrundelse:** Constitution II kræver, at afhængigheder kun peger nedad, og at præsentationen
  ikke tilgår databasen. Uden reglerne kunne Next.js Server Components kalde databasen direkte.
- **Alternativer:** Kun en konvention (brydes let). Separate pakker i et monorepo (mere opsætning).

## R-11 Brugerflade: React, shadcn/ui, Tailwind og EvilCharts

- **Beslutning:**
  - Siderne er client components, der henter data via REST med TanStack Query og en typed klient:
    `openapi-fetch` med typer, som `openapi-typescript` genererer ud fra OpenAPI-dokumentet. Der er
    ingen databasekald eller server-imports i komponenterne.
  - UI bygges med shadcn/ui og Tailwind CSS 4. Dashboardets søjle- og linjediagrammer bygges med EvilCharts-komponenter til Recharts. Komponenterne tilføjes via shadcn og bruger de samme farver og talformater som resten af brugerfladen. [Installationsvejledning](https://evilcharts.com/docs/recharts/installation)
  - Registreringen til shift manager er mobile-first med store felter og numerisk tastatur
    (`inputMode="decimal"`).
  - Next.js' request-proxy (`src/proxy.ts`, der hed `middleware.ts` i ældre versioner) sender
    brugere uden session-cookie til `/login`. Den er kun til brugeroplevelsen; den rigtige kontrol
    sker i API'et.
  - Alle tekster er på dansk. Beløb formateres med `Intl.NumberFormat('da-DK')`.
- **Begrundelse:** Gruppens valg. Typer fra OpenAPI holder frontend og API i takt. TanStack Query
  giver tilstande for indlæsning, fejl og genhentning uden egen kode.
- **Alternativer:** Server Components med direkte databasekald (strider mod constitution II). SWR
  (fint, men TanStack Query håndterer ændringer bedre).

## R-12 Ledelsesdashboard

- **Beslutning:** Siden `/dashboard` (kun manager) viser:
  - KPI-kort: omsætning, udgifter, dækningsbidrag, fuldt resultat, betalende gæster, barsalg pr.
    gæst og antal tabsdage.
  - Et søjlediagram pr. åbningsdag: stablet omsætning (entré, bar, garderobe) mod udgifter
    (aftenens egne plus andel af faste udgifter).
  - En linjegraf over tid med dækningsbidrag og fuldt resultat.
  - En tabel, hvor tab er markeret med tekst og ikon – ikke kun farve.
  - Filtre: periode (fra–til), eventtype, arrangør, eventnavn og "udelad særlige forhold".
  - Alt kommer fra ét endpoint, `GET /api/v1/reports/period`, og beregnes i services.
- **Begrundelse:** Dækker US-01, US-02, US-03, US-11 og markering under mål (US-09). Ét endpoint
  betyder én beregning, så KPI-kort, grafer og tabel altid stemmer (NF-07). Tabellen gør graferne
  tilgængelige.
- **Alternativer:** Tableau eller Power BI oven på databasen (kræver databaseadgang udefra –
  fravalgt i v1). Et senere udtræk er muligt med månedsudtrækket (US-10).

## R-13 Beregningsregler

- **Beslutning:** Alle beregninger sker i øre i services og er enhedstestet.
  - **Omsætning** = summen af indtægtskilder med status `registered` eller `closed` (0 kr.).
    Mangler en kilde (ikke registreret eller `missing`), er resultatet foreløbigt. Findes ingen
    indtægter, er der intet resultat.
  - **Aftenens udgifter** = summen af udgifterne på datoen. **Dækningsbidrag** = omsætning −
    aftenens udgifter.
  - **Andel af faste udgifter:** Månedens faste udgifter T fordeles på månedens N åbningsdage
    (uanset status), sorteret efter dato. Hver dag får `floor(T/N)`, og de første `T mod N` dage
    får 1 øre ekstra, så summen er præcis T (FR-037). Er der ingen faste udgifter for måneden,
    mangler det fulde resultat.
  - **Fuldt resultat** = dækningsbidrag − andel af faste udgifter. **Tab**: fuldt resultat < 0,
    eller dækningsbidrag < 0, hvis det fulde resultat mangler.
  - **Udgift over flere aftener:** samme fordeling efter dato. Rækkerne får fælles
    `allocation_group_id` (antagelse Å-08).
  - **Barsalg** = indebar + udebar. **Pr. gæst** = barsalg / gæster, afrundet halvt op til
    nærmeste øre.
  - **Summer** bruger de tilgængelige værdier og markeres som foreløbige, hvis noget mangler.
    **Forholdstal** (pr. gæst, andele) beregnes kun, når alle indgående tal findes og nævneren ikke
    er 0 – ellers vises "mangler".
  - **Foreløbigt resultat**, hvis en indtægtskilde mangler eller der ikke er registreret en
    personaleudgift (advarsel). Mangler faste udgifter, påvirker det kun det fulde resultat.
- **Begrundelse:** FR-018–FR-022, FR-034–FR-037 og SC-005 (0 kr. i afvigelse).
- **Alternativer:** Fordeling af faste udgifter efter omsætning (mere retvisende, men spec'en siger
  ligeligt).

## R-14 Historik (audit)

- **Beslutning:**
  - Tabellen `audit_log` er append-only. Services skriver historikposter i samme transaktion som
    ændringen: oprettelse (ny værdi), ændring (én post pr. felt med gammel og ny værdi), sletning
    (gammel værdi) og afslutning af en aften.
  - En database-trigger afviser `UPDATE` og `DELETE` på tabellen.
  - En aftens historik viser posterne for datoen og de ændringer i samme måned, der påvirker
    andelen af faste udgifter.
- **Begrundelse:** FR-030, FR-031, NF-03 og constitution III.
- **Alternativer:** Trigger-baseret audit af alle tabeller (kender ikke appens bruger uden ekstra
  opsætning). Event sourcing (overkill).

## R-15 Test

- **Beslutning:**
  - Vitest bruges til enhedstest (beregninger, fordeling, beløbsparser, validering) og til
    integrationstest af API'et via `app.request()` mod en rigtig PostgreSQL i Testcontainers
    (`@testcontainers/postgresql`).
  - **Adgangsmatrix-test:** for hver operation i OpenAPI-dokumentet og hver rolle plus anonym
    kontrolleres `401` eller `403` ud fra `x-roles` (SC-007).
  - **Kontrakttest:** det genererede OpenAPI-dokument skal have de samme operationer (metode, sti og
    succes-statuskode) som [contracts/openapi.yaml](contracts/openapi.yaml).
  - Playwright E2E-test af P1-forløbene mod den kørende compose-stak. Testdata oprettes via API'et.
  - **Ydelsestjek:** 156 aftener oprettes via API'et, og `GET /opening-days/{date}/result` og
    `GET /reports/period` måles (SC-003).
  - Hvert acceptkriterie for P1 får mindst én automatiseret test (constitution V).
  - GitHub Actions kører lint, typecheck, test, kontrakttest og Playwright E2E mod compose-stakken
    ved hver pull request, og branch protection på `main` kræver, at alle jobs er grønne.
- **Begrundelse:** Constitution V og SC-005–SC-010. En rigtig PostgreSQL fanger fejl i constraints
  og migrationer.
- **Alternativer:** Jest (mere besvær med ESM og TypeScript). En mock-database (fanger ikke fejl i
  constraints).

## R-16 Docker og drift

- **Beslutning:**
  - `docker-compose.yml` har to services:
    - `app`: multi-stage build fra `node:24-alpine`, Next.js med `output: 'standalone'`, kører som
      ikke-root bruger og publicerer port 3000.
    - `db`: `postgres:17-alpine` uden publiceret port, med volume `pgdata` og healthcheck
      `pg_isready`.
  - `app` venter på `db` (`depends_on: condition: service_healthy`) og har healthcheck på `/login`,
    som er den eneste offentlige side.
  - Hemmeligheder ligger kun i `.env`, som er git-ignoreret. Compose bruger `${VAR:?}`, og
    `.env.example` har ingen rigtige værdier. `.dockerignore` udelukker `_resources/`, `specs/` og
    `.git`, så interview og casemateriale ikke kommer med i imaget.
  - Ved opstart køres migrationer, derefter oprettes den første manager (hvis der ingen brugere er),
    og så starter serveren.
  - I drift kører appen bag en HTTPS-reverse proxy (fx Caddy) på en lille Linux-VM i EU eller på
    klubbens egen maskine, med `COOKIE_SECURE=true`.
- **Begrundelse:** Eksamenskravet om Docker Compose, constitution IV–VI og fokusområde 8.
- **Alternativer:** Tre services med separat migrate-service eller nginx (fravalgt for enkelhedens
  skyld).

## R-17 Backup og gendannelse

- **Beslutning:** `pg_dump -Fc` kører inde i db-containeren og skriver til en fil, som kopieres ud
  med `docker compose cp`. Det undgår, at PowerShells `>` ødelægger de binære data. Gendannelse sker
  med `pg_restore --clean --if-exists`. Begge dele afprøves mindst én gang og dokumenteres
  (SC-009). Scripts ligger i `scripts/` (sh og ps1).
- **Begrundelse:** NF-09 og constitution V.
- **Alternativer:** Snapshot af volumet (afhænger af værtsmaskinen).

## R-18 Åbne punkter og antagelser i planen

- **Q2 fra clarify blev ikke besvaret.** Planen antager, at shift manageren kan oprette en
  åbningsdag for driftsdatoen eller tidligere, hvis bookeren ikke har gjort det (tilføjet i spec'ens
  Assumptions). Ændres svaret, berører det kun rollerne på `POST /opening-days`.
- **Sprog:** Dagens night reports skrives på engelsk. Brugerfladen er dansk (constitution VI), og
  fritekstfelter accepterer alle sprog. Viser brugertesten (SC-004), at shift managere har brug for
  engelsk, kræver det en ændring af constitution.
- **Å-punkter:** Spec'ens antagelser gælder. Datamodellen er lavet, så de mest sandsynlige
  ændringer – fx bookerens adgang (Å-12) og fordeling af udgifter over flere aftener (Å-08) – kun
  kræver ændringer i services og rolleerklæringer, ikke i tabellerne.
