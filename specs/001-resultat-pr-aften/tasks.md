---

description: "Opgaveliste for implementering af resultat pr. åbningsdag"
---

# Tasks: Resultat pr. åbningsdag for Natklubben

**Input**: Designdokumenterne i `specs/001-resultat-pr-aften/`

**Prerequisites**: [plan.md](plan.md), [spec.md](spec.md), [research.md](research.md),
[data-model.md](data-model.md), [contracts/](contracts/), [quickstart.md](quickstart.md)

**Tests**: Med. Constitution V kræver mindst én automatiseret test pr. acceptkriterie for
Must-stories og test af validering, resultatberegning og rolleadgang, også fejltilfælde. Testopgaverne
står først i hver fase og skal fejle, før koden skrives.

**Organization**: Opgaverne er grupperet efter de 8 user stories i spec.md, så hver story kan bygges
og testes for sig.

## Format: `[ID] [P?] [Story] Beskrivelse`

- **[P]**: Kan køres parallelt (andre filer og ingen afhængighed til ufærdige opgaver i samme gruppe).
- **[USn]**: User Story n i spec.md. Systemkravets numre (US-05, US-14 …) står i parentes i
  beskrivelserne for sporbarhed.
- **Citater** i formen `data-model.md: tabel.kolonne` henviser til den kanoniske regel for feltet.
  Reglen gentages ikke i opgaven.
- **Operationer** (fx `putRevenue`) er `operationId` i [contracts/openapi.yaml](contracts/openapi.yaml),
  som er kilden til stier, skemaer og statuskoder. Roller og scope står i
  [contracts/README.md](contracts/README.md).

## Path Conventions

- Ét Next.js-projekt i repo-roden (plan.md, Project Structure).
- Controllere: `src/app/api/[[...route]]/`, services: `src/server/services/`, repositories:
  `src/server/repositories/`, sider: `src/app/(app)/`, test: `tests/`.
- Hver fil i `_controllers/` eksporterer en router, som monteres med én linje i `_hono.ts`.
- Præcisering af plan og research R-05: Drizzle-skemaet deles i én fil pr. område under
  `src/server/db/schema/` med `index.ts`, så stories ikke redigerer samme fil.

---

## Phase 1: Setup (fælles infrastruktur)

**Purpose**: Projektet, værktøjerne og containerne findes, før der skrives forretningskode.

- [x] T001 Opret Next.js 16-projektet i repo-roden med App Router, TypeScript strict, Tailwind CSS 4, ESLint, `src/`-mappe og alias `@/*` (package.json, tsconfig.json, src/app/layout.tsx, src/app/globals.css). Roden er ikke tom, så kør `create-next-app` i en midlertidig mappe og flyt filerne ind. Bevar README.md, .gitignore, _resources/, specs/, .specify/, .claude/ og .agents/
- [x] T002 Installér afhængighederne fra plan.md Technical Context i package.json: `hono`, `@hono/zod-openapi`, `@hono/swagger-ui`, `zod`, `drizzle-orm`, `drizzle-zod`, `postgres`, `@node-rs/argon2`, `@tanstack/react-query`, `openapi-fetch`, `recharts`, `server-only` og som dev-afhængigheder `drizzle-kit`, `openapi-typescript`, `vitest`, `@testcontainers/postgresql`, `@playwright/test`, `tsx`, `yaml`
- [x] T003 Initialisér shadcn/ui (components.json) og tilføj button, input, label, card, table, select, dialog, tabs, badge, alert, sonner, chart, command og popover i src/components/ui/. Tilføj EvilCharts-komponenter til søjle- og linjediagrammer via shadcn (R-11).
- [x] T004 [P] Konfigurér next.config.ts med `output: 'standalone'` og sikkerhedsheadere via `headers()`: CSP, `frame-ancestors 'none'`, `X-Content-Type-Options: nosniff` og `Referrer-Policy` (research R-09)
- [x] T005 [P] Tilføj lagreglerne med `no-restricted-imports` i eslint.config.mjs (research R-10): `src/app/(app)/**`, `src/app/login/**`, `src/components/**` og `src/lib/**` må ikke importere `@/server/**`; `src/app/api/**` må ikke importere `@/server/repositories/**`, `@/server/db/**` eller `drizzle-orm`; `src/server/services/**` må ikke importere `drizzle-orm` eller `@/server/db/**`
- [x] T006 [P] Opret vitest.config.ts med aliasset `@` → src og `server-only` → tests/support/empty.ts, projekterne unit (tests/unit) og integration (tests/integration og tests/contract) med globalSetup tests/support/global-setup.ts og JUnit-reporter til test-results/vitest.xml
- [x] T007 [P] Opret playwright.config.ts med baseURL fra `E2E_BASE_URL` (standard `http://localhost:3000`), projekterne desktop og mobil (telefonbredde), én worker og reporterne html og junit i test-results/
- [x] T008 [P] Tilføj scripts i package.json: dev, build, start, lint, typecheck (`tsc --noEmit`), test, test:unit, test:integration, test:contract, test:e2e, perf (`tsx scripts/perf.ts`), db:generate (`drizzle-kit generate`) og gen:api-types (`tsx scripts/gen-api-types.ts`)
- [x] T009 [P] Udvid .gitignore med .next/, backups/, test-results/, playwright-report/ og *.jar; opret .env.example med alle variabler fra quickstart.md afsnit 2 uden rigtige værdier; opret .dockerignore med _resources/, specs/, .specify/, .claude/, .agents/, .git, node_modules, .next, .env, backups/ og test-results/
- [x] T010 [P] Opret Dockerfile med multi-stage build (deps → build → runner på node:24-alpine, ikke-root bruger, port 3000), der kopierer .next/standalone, .next/static, public og drizzle/, fordi migrationerne ikke er med i standalone-outputtet (research R-16)
- [x] T011 [P] Opret docker-compose.yml med `app` (build ., miljøvariabler med `${VAR:?}`, port `${APP_PORT:?}:3000`, `depends_on: db: condition: service_healthy`, healthcheck med `wget` på /login) og `db` (postgres:17-alpine, volumet pgdata, healthcheck `pg_isready`, ingen publiceret port) (research R-16)
- [x] T012 [P] Opret .github/workflows/ci.yml, der ved hver pull request kører to jobs på Node 24: `test` (npm ci, lint, typecheck, test og test:contract) og `e2e` (skriver en .env med testværdier uden rigtige hemmeligheder, kører `docker compose up -d --build --wait`, kører `npm run test:e2e` med `E2E_BASE_URL` sat til appens port og stopper stakken igen). Begge jobs gemmer test-results/ og playwright-report/ som artefakter (research R-15)

---

## Phase 2: Foundational (blokerende forudsætninger)

**Purpose**: Database, login, historik, API-skelet, åbningsdage og brugerfladens skal, som alle
stories bygger på.

**⚠️ CRITICAL**: Ingen story kan begynde, før denne fase er færdig.

### Database

- [x] T013 Opret src/server/db/schema/enums.ts med alle enums fra data-model.md Enums (`role`, `opening_day_status`, `special_condition`, `event_type`, `dj_origin`, `revenue_source`, `revenue_status`, `expense_group`, `goal_metric`, `audit_action`) som Drizzle `pgEnum`
- [x] T014 [P] Opret src/server/db/schema/auth.ts med tabellerne users og sessions (data-model.md: users.id, users.username, users.display_name, users.role, users.password_hash, users.is_active, users.must_change_password, users.failed_login_attempts, users.locked_until, users.last_login_at, users.created_at, users.updated_at, sessions.id, sessions.user_id, sessions.expires_at, sessions.created_at)
- [x] T015 [P] Opret src/server/db/schema/audit.ts med tabellen audit_log og dens indeks (data-model.md: audit_log.id, audit_log.occurred_at, audit_log.user_id, audit_log.action, audit_log.entity_type, audit_log.entity_id, audit_log.opening_day_date, audit_log.affects_month, audit_log.field, audit_log.old_value, audit_log.new_value)
- [x] T016 [P] Opret src/server/db/schema/opening-days.ts med tabellerne opening_days, events, organizers, djs og event_djs inkl. CHECK, UNIQUE, fremmednøgler med ON DELETE-adfærd og indeks (data-model.md: opening_days.id, opening_days.date, opening_days.age_limit, opening_days.entrance_price_ore, opening_days.special_condition, opening_days.special_condition_note, opening_days.status, opening_days.closed_by, opening_days.closed_at, opening_days.created_by, opening_days.created_at, opening_days.updated_at, events.id, events.opening_day_id, events.name, events.type, events.genre, events.organizer_id, events.position, events.created_at, events.updated_at, organizers.id, organizers.name, organizers.created_at, organizers.updated_at, djs.id, djs.name, djs.origin, djs.created_at, djs.updated_at, event_djs.event_id, event_djs.dj_id, event_djs.position)
- [x] T017 [P] Opret src/server/db/schema/registration.ts med tabellerne revenues (inkl. CHECK på status, beløb og begrundelse), guest_counts, cash_counts og night_reports (data-model.md: revenues.id, revenues.opening_day_id, revenues.source, revenues.status, revenues.amount_ore, revenues.missing_reason, revenues.updated_by, revenues.created_at, revenues.updated_at, guest_counts.opening_day_id, guest_counts.paying, guest_counts.guest_list, guest_counts.regular_plus_one, guest_counts.companions, guest_counts.updated_by, guest_counts.created_at, guest_counts.updated_at, cash_counts.opening_day_id, cash_counts.difference_ore, cash_counts.float_start_ore, cash_counts.cash_total_ore, cash_counts.updated_by, cash_counts.created_at, cash_counts.updated_at, night_reports.opening_day_id, night_reports.mood_score, night_reports.mood_comment, night_reports.narrative, night_reports.problems, night_reports.damages, night_reports.follow_up_notes, night_reports.updated_by, night_reports.created_at, night_reports.updated_at)
- [x] T018 [P] Opret src/server/db/schema/expenses.ts med tabellerne expense_categories, expenses og fixed_costs (data-model.md: expense_categories.id, expense_categories.name, expense_categories.group, expense_categories.is_hidden, expense_categories.is_system, expense_categories.created_at, expense_categories.updated_at, expenses.id, expenses.opening_day_id, expenses.category_id, expenses.amount_ore, expenses.description, expenses.dj_id, expenses.allocation_group_id, expenses.created_by, expenses.updated_by, expenses.created_at, expenses.updated_at, fixed_costs.id, fixed_costs.month, fixed_costs.category_id, fixed_costs.amount_ore, fixed_costs.note, fixed_costs.updated_by, fixed_costs.created_at, fixed_costs.updated_at)
- [x] T019 Opret src/server/db/schema/index.ts (re-eksport af skemafilerne) og drizzle.config.ts (schema src/server/db/schema/index.ts, out drizzle, dialect postgresql, `DATABASE_URL`)
- [x] T020 Generér drizzle/0000_fundament.sql med `npm run db:generate -- --name fundament` og en custom migration med `npx drizzle-kit generate --custom --name audit_trigger`, der opretter funktionen og triggeren `audit_log_append_only` i drizzle/0001_audit_trigger.sql (data-model.md: audit_log); gennemgå SQL'en og commit mappen drizzle/
- [x] T021 Opret src/server/db/client.ts (postgres.js og Drizzle fra `DATABASE_URL`, én pool genbrugt ved hot reload) og src/server/repositories/tx.ts med `runInTransaction(fn)`, så services kan bruge transaktioner uden at importere db (research R-10); begge filer starter med `import 'server-only'`
- [x] T022 Opret src/server/db/seed.ts, der idempotent indsætter de seedede kategorier fra data-model.md (afsnittet expense_categories, Seed) som systemkategorier (data-model.md: expense_categories.name, expense_categories.group, expense_categories.is_system)

### Testinfrastruktur og fundamenttest (skrives før implementeringen)

- [x] T023 [P] Opret tests/support/empty.ts (tomt modul til `server-only`-aliasset) og tests/support/global-setup.ts, der starter `postgres:17-alpine` med @testcontainers/postgresql, kører migrationerne i drizzle/ og seed og sætter `DATABASE_URL` for testene
- [x] T024 [P] Opret tests/support/api.ts med `call(method, path, { body, cookie })` via Hono-appens `app.request()` med `Origin`-header, `createUser(role)`, `loginAs(role)` (returnerer cookie), `resetDb()` (TRUNCATE … RESTART IDENTITY CASCADE – ikke DELETE, som triggeren afviser – og seed igen), datohjælpere relativt til driftsdatoen (`pastDate(n)`, `futureDate(n)`) og fixtures, der indsætter åbningsdage, events, indtægter, gæstetal, kasseopgørelse, night report, udgifter og faste udgifter direkte i databasen, så hver story kan testes uden de andre storys endpoints
- [x] T025 [P] Opret tests/e2e/support/api.ts, der logger ind og opretter brugere og testdata via REST API'et mod den kørende stak (research R-15); hver spec bruger sin egen måned i fortiden, så specs ikke deler data
- [x] T026 [P] Unit tests i tests/unit/money.test.ts: `parseKroner` og `formatOre` ("1.234,56" → 123456, "26.050,00" ↔ 2605000; "1.234,567", "abc" og "-5" afvises; "-70,00" tilladt med `allowNegative`) (FR-015)
- [x] T027 [P] Unit tests i tests/unit/driftsdato.test.ts: kl. 05:00 dansk tid den 2026-01-31 giver driftsdato 2026-01-30, kl. 08:00 giver 2026-01-31, korrekt ved skift til sommer- og vintertid og uafhængigt af processens `TZ`; ISO-ugedag; `suggestAgeLimit` (FR-004)
- [x] T028 [P] Unit tests i tests/unit/day-summary.test.ts, tests/unit/allocation.test.ts og tests/unit/ratios.test.ts: omsætning i alt, foreløbig, gæster i alt og "komplet" med night report 1–3 fra quickstart V2–V4 (7778200 foreløbig, 7305000, 9325025); `splitEvenly` (10000 på 3 = 3334 + 3333 + 3333, 150001 på 2 = 75001 + 75000, summen er altid T); forholdstal med afrunding halvt op (5173200 / 600 = 8622, 5173200 / 675 = 7664) og null, når et tal mangler eller nævneren er 0 (data-model.md, Beregnede værdier og Tilstande)
- [x] T029 [P] Integration test i tests/integration/auth.test.ts: `login` sætter cookien `session` (HttpOnly, SameSite=Lax, Path=/, Secure kun ved `COOKIE_SECURE=true`); ukendt bruger og forkert kode giver samme 401-tekst; `getCurrentUser` uden cookie giver 401; `logout` sletter sessionen; sessionen udløber efter 12 timers inaktivitet og fornyes ved brug (udløb simuleres i databasen); `/api/v1/openapi.json` og `/api/v1/docs` kræver login; første manager oprettes fra miljøvariablerne med krav om nyt kodeord
- [x] T030 [P] Integration test i tests/integration/audit-log.test.ts: UPDATE og DELETE på audit_log afvises af triggeren (FR-030), og oprettelse af en åbningsdag giver en historikpost med bruger, tidspunkt og ny værdi
- [x] T031 [P] Integration test i tests/integration/errors.test.ts: ugyldig dato giver 422 `application/problem+json` med `errors`; ukendt rute giver 404 problem+json; en forbindelsesfejl fra postgres.js (fx `ECONNREFUSED`) oversættes af fejlhåndteringen til 503 med "Databasen svarer ikke lige nu. Prøv igen om lidt." og uden stacktrace
- [x] T032 [P] Contract test i tests/contract/openapi-contract.test.ts: læs contracts/openapi.yaml med pakken `yaml` og det genererede dokument fra `GET /api/v1/openapi.json`; hver genereret operation skal findes i kontrakten med samme metode, sti, succes-statuskode, `operationId` og `x-roles`/`x-public`
- [x] T033 [P] Integration test i tests/integration/opening-days-core.test.ts: `createOpeningDay` (aldersgrænse foreslås, 409 ved en dato, der findes), `getOpeningDay` med events og lineup, `searchOpeningDays` nyeste først, shift manager-scope (dato efter driftsdatoen → 403, egen aften med dato ≤ driftsdato må oprettes, afsluttet aften → 403), rolleregler ved `updateOpeningDay` (shift manager kun aldersgrænse og entrépris, booker kun planlagte dage og på afsluttede kun særlige forhold), `addEvent`/`updateEvent`/`deleteEvent` og navne på arrangører og DJs, der er unikke uden forskel på store og små bogstaver (409); hver skrivning giver historikposter med bruger, tidspunkt og gammel og ny værdi (SC-008)

### Server: login, historik, fejl og scope

- [x] T034 [P] Opret src/server/auth/password.ts (Argon2id hash og verify med @node-rs/argon2) og src/server/auth/token.ts (256-bit tilfældigt token og SHA-256-hex som sessions-id) (research R-07; data-model.md: users.password_hash, sessions.id)
- [x] T035 [P] Opret src/server/services/errors.ts med domænefejl uden HTTP-viden: NotFoundError, ForbiddenError, ConflictError (med valgfri `missing`-liste), ValidationError (feltliste), LockedError (med `retryAfterSeconds`) og UnauthenticatedError
- [x] T036 [P] Opret src/lib/driftsdato.ts (driftsdato = datoen i Europe/Copenhagen for tidspunktet minus 8 timer, beregnet med `Intl.DateTimeFormat` og `timeZone`, samt ISO-ugedag) og src/lib/opening-day.ts (`suggestAgeLimit(date)` efter FR-004) (research R-06), så T027 består
- [x] T037 [P] Opret src/lib/money.ts med `parseKroner` og `formatOre` (`Intl.NumberFormat('da-DK')`) (research R-06), så T026 består
- [x] T038 [P] Opret src/server/repositories/user.repository.ts (find på `lower(username)` og id, opret, opdater, tæl aktive managere) og src/server/repositories/session.repository.ts (opret, find med bruger, forny udløb, slet, slet alle for en bruger) (data-model.md: users.username, users.role, users.is_active, sessions.user_id, sessions.expires_at)
- [x] T039 [P] Opret src/server/repositories/audit.repository.ts med insert (valgfri tx) og liste for en dato og en måned, som US6 bruger (data-model.md: audit_log.opening_day_date, audit_log.affects_month)
- [x] T040 Opret src/server/services/audit.service.ts: byg historikposter for `create` (ny værdi), `update` (én post pr. ændret felt med gammel og ny værdi), `delete` (gammel værdi) og `close`, sæt `opening_day_date` og `affects_month` og skriv aldrig adgangskoder, hashes eller tokens (data-model.md: audit_log.user_id, audit_log.action, audit_log.entity_type, audit_log.entity_id, audit_log.field, audit_log.old_value, audit_log.new_value, audit_log.occurred_at)
- [x] T041 Opret src/server/services/auth.service.ts med `login` (brugernavnet gøres til små bogstaver før opslag, verify, opret session, sæt sidste login), `logout`, `resolveSession` (afviser inaktive brugere og udløbne sessioner og fornyer udløbet ved brug) og `ensureInitialManager` fra `INITIAL_MANAGER_USERNAME` og `INITIAL_MANAGER_PASSWORD`, når der ingen brugere er, med historikpost uden bruger (data-model.md: users.last_login_at, users.must_change_password, sessions.expires_at, audit_log.user_id)
- [x] T042 Opret src/server/services/scope.ts med `assertDayAccess(user, day, action)` efter reglerne i contracts/README.md og research R-08: shift manager-scope ud fra driftsdatoen, bookerens ændringer kun på planlagte dage (særlige forhold altid) og ændringer på afsluttede dage kun for manager (Å-04) (data-model.md: opening_days.status, opening_days.date)
- [x] T043 Opret src/server/db/migrate.ts og src/instrumentation.ts: `register()` kører kun i Node.js-runtime og kører migrationerne i drizzle/ med `drizzle-orm/postgres-js/migrator`, derefter seed (T022) og `ensureInitialManager` (T041); fejler et trin, stopper opstarten (research R-05 og R-16)

### API-skelet (controllerlaget)

- [x] T044 Opret src/app/api/[[...route]]/_schemas/common.ts med fælles Zod-skemaer svarende til components i contracts/openapi.yaml (IsoDate, YearMonth, AmountOre, NullableAmountOre, Id, Weekday, UserRef, ProblemDetails, FieldError, MissingItem) og src/app/api/[[...route]]/_schemas/factory.ts med `createSchemaFactory({ zodInstance: z })`, hvor `z` kommer fra `@hono/zod-openapi` (research R-03)
- [x] T045 Opret src/app/api/[[...route]]/_middleware/problem.ts, der oversætter domænefejlene fra T035 til `application/problem+json` (401, 403, 404, 409 med `missing`, 422 med `errors`, 429 med `Retry-After`) og databaseforbindelsesfejl til 503 med den danske tekst, uden stacktrace og uden hemmeligheder i logs (research R-09), så T031 består
- [x] T046 Opret src/app/api/[[...route]]/_middleware/session.ts (læser cookien `session` og slår brugeren op via auth.service) og src/app/api/[[...route]]/_middleware/define-route.ts med `requireAuth` (401), `requireRole` (403) og `defineRoute({ roles | public, ...createRoute })`, der sætter `x-roles` eller `x-public` i OpenAPI og tilføjer middlewaren (research R-08)
- [x] T047 Opret src/app/api/[[...route]]/_hono.ts (OpenAPIHono med `basePath('/api')`, `secureHeaders()`, `csrf()`, `defaultHook` til 422, `onError` fra T045, `notFound`, sessionsmiddleware, `/v1/openapi.json` med `getOpenAPI31Document` og samme info, servers og securityScheme som kontrakten samt `/v1/docs` med Swagger UI, begge bag `requireAuth`) og src/app/api/[[...route]]/route.ts (`export const runtime = 'nodejs'` og GET, POST, PUT, PATCH og DELETE = `handle(app)`) (research R-02)
- [x] T048 Opret src/app/api/[[...route]]/_controllers/auth.ts med `login` (offentlig; cookie HttpOnly, SameSite=Lax, Path=/ og Secure, når `COOKIE_SECURE=true`), `logout` og `getCurrentUser` efter kontrakten, så T029 består

### Åbningsdage, events, arrangører og DJs (kerne)

- [x] T049 Opret src/server/repositories/opening-day.repository.ts: opret, opdater, find på dato og søg (fra–til, status, limit og offset, nyeste først) med events, lineup og de registreringsdata, der bruges til OpeningDaySummary (indtægtsrækker, gæstetal, kasseopgørelse og night report-felter), i én forespørgsel pr. kald (data-model.md: opening_days.date, opening_days.status, events.opening_day_id, events.position, event_djs.event_id, event_djs.dj_id, event_djs.position)
- [x] T050 [P] Opret src/server/repositories/organizer.repository.ts og src/server/repositories/dj.repository.ts (list med navnesøgning, opret og opdater) (data-model.md: organizers.name, djs.name, djs.origin)
- [x] T051 [P] Opret src/server/services/calc/day-summary.ts med rene funktioner til omsætning i alt og foreløbig, gæster i alt og "komplet" (inkl. mindst ét event) efter data-model.md, Beregnede værdier og Tilstande (data-model.md: revenues.status, revenues.amount_ore, guest_counts.paying, guest_counts.guest_list, guest_counts.regular_plus_one, guest_counts.companions, cash_counts.difference_ore, cash_counts.float_start_ore, cash_counts.cash_total_ore, night_reports.mood_score, night_reports.narrative)
- [x] T052 [P] Opret src/server/services/calc/allocation.ts med `splitEvenly(totalOre, n)` efter data-model.md, Beregnede værdier (andel af faste udgifter og fordeling over flere aftener); den bruges af US3 og US4
- [x] T053 [P] Opret src/server/services/calc/ratios.ts med barsalg, beløb pr. gæst (afrunding halvt op til nærmeste øre) og procentandele, der kun beregnes, når alle tal findes og nævneren ikke er 0 (data-model.md, Beregnede værdier), så T028 består
- [x] T054 Opret src/server/services/opening-day.service.ts: opret (aldersgrænse via `suggestAgeLimit`, hvis den ikke angives; events og lineup i samme transaktion), hent og søg (OpeningDaySummary med felterne fra T051), opdater med rollereglerne fra scope.ts og `addEvent`, `updateEvent` og `deleteEvent`; alle ændringer i historikken, og oprettelse får `affects_month` (data-model.md: opening_days.age_limit, opening_days.entrance_price_ore, opening_days.special_condition, opening_days.special_condition_note, opening_days.created_by, events.name, events.type, events.genre, events.organizer_id)
- [x] T055 [P] Opret src/server/services/directory.service.ts: list, opret og opdater arrangører og DJs; et navn, der findes, giver ConflictError (data-model.md: organizers.name, djs.name, djs.origin)
- [x] T056 Opret src/app/api/[[...route]]/_schemas/opening-days.ts og src/app/api/[[...route]]/_controllers/opening-days.ts med `searchOpeningDays` (foreløbig kun from, to, status, limit og offset), `createOpeningDay`, `getOpeningDay` og `updateOpeningDay` med roller og skemaer fra kontrakten
- [x] T057 [P] Opret src/app/api/[[...route]]/_controllers/events.ts med `addEvent`, `updateEvent` og `deleteEvent`
- [x] T058 [P] Opret src/app/api/[[...route]]/_schemas/directory.ts og src/app/api/[[...route]]/_controllers/directory.ts med `listOrganizers`, `createOrganizer`, `updateOrganizer`, `listDjs`, `createDj` og `updateDj` (nøgletal kommer i US5), så T033 består

### Brugerfladens skal

- [x] T059 Opret scripts/gen-api-types.ts, der genererer src/lib/api/schema.d.ts fra contracts/openapi.yaml med openapi-typescript; kør scriptet og commit filen
- [x] T060 Opret src/lib/api/client.ts: openapi-fetch-klient med `baseUrl: '/api/v1'` og typerne fra schema.d.ts; 401 sender til /login, og problem+json bliver til en typed fejl med `title`, `errors` og `missing` (research R-11)
- [x] T061 [P] Opret src/components/providers.tsx (TanStack Query og Toaster) og opdater src/app/layout.tsx med `lang="da"` og providers
- [x] T062 [P] Opret src/proxy.ts, der sender sider uden cookien `session` til /login og undtager /login, /api, /_next og statiske filer (kun brugeroplevelse, research R-11)
- [x] T063 [P] Opret src/app/login/page.tsx: dansk loginformular med samme fejltekst ved ukendt bruger og forkert kode, besked med ventetid ved 429 og efter login videre til /skift-adgangskode, hvis `mustChangePassword`, ellers til forsiden
- [x] T064 Opret src/app/(app)/layout.tsx (henter `getCurrentUser`, navigation efter rolle med begreberne fra systemkravet, log ud) og src/app/(app)/page.tsx, der sender manager til /dashboard, booker til /aftener og shift manager til /aftener/{driftsdato}/registrering (siderne bygges i US4, US5 og US2)
- [x] T065 [P] Opret src/app/(app)/aftener/[dato]/page.tsx som skal med dato, ugedag, status, events og links til registrering, udgifter og historik efter rolle; panelerne tilføjes i US4, US5 og US7
- [x] T066 [P] Opret fælles komponenter: src/components/missing-value.tsx (viser "mangler" for null, aldrig 0, FR-016), src/components/money.tsx (`formatOre`), src/components/forms/amount-input.tsx (kroner med komma, `inputMode="decimal"`, afviser tekst og mere end to decimaler før afsendelse med `parseKroner`) og src/components/states.tsx (indlæser, tom liste, "Ingen adgang" ved 403 og "Databasen svarer ikke lige nu. Prøv igen om lidt." ved 503)

**Checkpoint**: `docker compose up --build` starter, login virker, og test T026–T033 består. Stories
kan nu begynde.

---

## Phase 3: User Story 1 – Adgang med roller (Priority: P1) 🎯 MVP

**Goal**: Manageren opretter brugere med roller, hver rolle ser og gør kun det tilladte, og en
deaktiveret bruger kan ikke logge ind (US-05).

**Independent Test**: quickstart.md V1.

### Tests for User Story 1

- [x] T067 [P] [US1] Integration test i tests/integration/access-matrix.test.ts: for hver operation i det genererede OpenAPI-dokument giver et kald uden login 401 (undtagen `x-public`), hver rolle uden for `x-roles` får 403, og en rolle i `x-roles` får aldrig 401 (SC-007); testen dækker automatisk nye operationer fra de senere stories
- [x] T068 [P] [US1] Integration test i tests/integration/users.test.ts: `createUser` ('Shift1' gemmes som 'shift1', og 'SHIFT1' giver derefter 409; login med 'Shift1' virker; 422 ved kode under 12 tegn), `updateUser` (rolle og visningsnavn; deaktivering sletter brugerens sessioner, næste kald giver 401, login afvises, og registreringerne bevares; den sidste aktive manager kan ikke deaktiveres eller miste rollen → 409), 5 fejlede login → 429 med `Retry-After`, også med den rigtige kode, indtil låsen udløber (simuleres i databasen), `changePassword` logger andre sessioner ud, og så længe `mustChangePassword` er sat, giver alle andre operationer end `changePassword`, `getCurrentUser` og `logout` 403; `createUser` og `updateUser` giver historikposter uden adgangskoder eller hashes (SC-008)
- [x] T069 [P] [US1] E2E-test i tests/e2e/us1-adgang.spec.ts: quickstart V1 i browseren – uden login sendes man til /login, første login kræver ny kode, manageren opretter en shift manager og en booker, hver rolle ser kun sine menupunkter, og /dashboard viser "Ingen adgang" for shift manager og booker

### Implementation for User Story 1

- [x] T070 [US1] Opret src/server/services/user.service.ts med `listUsers`, `createUser` (brugernavnet gøres til små bogstaver før lagring, Argon2id-hash af startkoden og krav om nyt kodeord) og `updateUser` (visningsnavn, rolle, aktiv og ny kode; deaktivering sletter sessionerne; den sidste aktive manager giver ConflictError); brugere slettes aldrig, og ændringerne står i historikken uden adgangskoder (data-model.md: users.username, users.display_name, users.role, users.is_active, users.must_change_password)
- [x] T071 [US1] Udvid src/server/services/auth.service.ts med lås efter 5 fejlforsøg i 15 minutter (LockedError med `retryAfterSeconds`), nulstilling ved korrekt login og `changePassword` (12–128 tegn, sletter brugerens andre sessioner, fjerner kravet om nyt kodeord), og tilføj i src/app/api/[[...route]]/_middleware/session.ts en regel, der giver 403 for alle andre operationer end `changePassword`, `getCurrentUser` og `logout`, mens kravet om nyt kodeord gælder (data-model.md: users.failed_login_attempts, users.locked_until, users.must_change_password)
- [x] T072 [US1] Opret src/app/api/[[...route]]/_schemas/users.ts og src/app/api/[[...route]]/_controllers/users.ts med `listUsers`, `createUser` og `updateUser`, og tilføj `changePassword` i src/app/api/[[...route]]/_controllers/auth.ts
- [x] T073 [P] [US1] Opret src/app/(app)/skift-adgangskode/page.tsx: ny kode (12–128 tegn) skrevet to gange, tvunget ved første login og derefter videre til forsiden
- [x] T074 [P] [US1] Opret src/app/(app)/indstillinger/brugere/page.tsx (kun manager): liste med deaktiverede brugere, opret bruger (brugernavn, visningsnavn, rolle og startkode), skift rolle og deaktiver eller genaktiver med bekræftelse
- [x] T075 [US1] Vis kun rollens menupunkter i src/app/(app)/layout.tsx, og lad sider, der får 403, vise "Ingen adgang" via src/components/states.tsx

**Checkpoint**: quickstart V1 består, og T067–T069 er grønne.

---

## Phase 4: User Story 2 – Registrere aftenen ved lukning (Priority: P1)

**Goal**: Shift manageren registrerer indtægter pr. kilde (registreret, lukket eller mangler),
gæstetal, kasseopgørelse og night report for en åbningsdag (US-14, US-15, US-16).

**Independent Test**: quickstart.md V2–V4 uden "Afslut aften", som kommer i US6.

### Tests for User Story 2

- [x] T076 [P] [US2] Integration test i tests/integration/registration.test.ts: night report 1–3 fra quickstart V2–V4 via `putRevenue`, `putGuestCounts`, `putCashCount` og `putNightReport`; `getRevenues` giver `totalOre` 7778200 med `isProvisional: true` (garderobe `missing`), 7305000 uden foreløbig (udebar `closed` tæller 0) og 9325025; `missing` uden begrundelse og `closed` med beløb giver 422; negativ kassedifference accepteres, mens andre negative beløb, tekst og decimaltal i gæstetal giver 422; et gentaget PUT opdaterer samme række; booker læser indtægter, gæstetal og night report, men får 403 på kasseopgørelsen og alle PUT; shift manager får 403 efter driftsdatoen og på afsluttede aftener; hver ændring giver historikposter med gammel og ny værdi; aftenen findes via `searchOpeningDays` på datoen (from = to) med `nightReportExists: true`, når night reporten er gemt (søgning på arrangør testes i T106)
- [x] T077 [P] [US2] E2E-test i tests/e2e/us2-registrering.spec.ts: shift manager i mobilvisning registrerer quickstart V2 (uden afslutning), ser omsætning 77.782,00 markeret som foreløbig, gæster i alt 675 og "mangler" ved garderoben, ser definitionerne ved gæstefelterne og får den eksisterende registrering, når siden åbnes igen

### Implementation for User Story 2

- [x] T078 [P] [US2] Opret src/server/repositories/revenue.repository.ts med liste for en dag og upsert pr. kilde i en transaktion (data-model.md: revenues.opening_day_id, revenues.source, revenues.status, revenues.amount_ore, revenues.missing_reason, revenues.updated_by)
- [x] T079 [P] [US2] Opret src/server/repositories/guest-count.repository.ts, src/server/repositories/cash-count.repository.ts og src/server/repositories/night-report.repository.ts med hent og upsert i en transaktion (data-model.md: guest_counts.opening_day_id, guest_counts.updated_by, cash_counts.opening_day_id, cash_counts.updated_by, night_reports.opening_day_id, night_reports.mood_comment, night_reports.problems, night_reports.damages, night_reports.follow_up_notes, night_reports.updated_by)
- [x] T080 [US2] Opret src/server/services/registration.service.ts: `getRevenues` (altid fire kilder, `not_registered` uden række, total og foreløbig via calc/day-summary.ts), `putRevenue` (statusreglerne og scope via scope.ts), hent og gem gæstetal (med gæster i alt), kasseopgørelse (aldrig for booker) og night report (med `exists`); hver ændring gemmes i samme transaktion som historikposten (data-model.md: revenues.status, revenues.amount_ore, revenues.missing_reason, cash_counts.difference_ore, guest_counts.paying, night_reports.mood_score, night_reports.narrative)
- [x] T081 [US2] Opret src/app/api/[[...route]]/_schemas/registration.ts (RevenueInput som discriminated union på `status`, GuestCountsInput, CashCountInput og NightReportInput) og src/app/api/[[...route]]/_controllers/registration.ts med `getRevenues`, `putRevenue`, `getGuestCounts`, `putGuestCounts`, `getCashCount`, `putCashCount`, `getNightReport` og `putNightReport`
- [x] T082 [P] [US2] Opret src/components/forms/opening-day-form.tsx og src/app/(app)/aftener/ny/page.tsx: opret aften med dato (forslag: driftsdatoen), aldersgrænse udfyldt med `suggestAgeLimit`, entrépris og events (navn, type, genre, arrangør og lineup fra listerne eller oprettet nye); formularen bruges også af registreringssiden, når aftenen mangler (antagelse fra clarify Q2)
- [x] T083 [US2] Opret src/app/(app)/aftener/[dato]/registrering/page.tsx (mobile-first): sektionen Indtægter med én række pr. kilde og valget Registreret, Lukket eller Mangler (beløb med amount-input eller begrundelse) og totalen beregnet af serveren; siden åbner den eksisterende registrering og viser "Opret aftenen" med opening-day-form, hvis datoen ikke findes
- [x] T084 [US2] Opret src/lib/guest-categories.ts (definitionerne af de fire gæstekategorier fra systemkrav afsnit 5.3, markeret som afventende Å-06, så de kan ændres ét sted) og sektionerne src/components/registration/guest-counts-section.tsx (definition ved hvert felt, betalende og gæster i alt, FR-008), src/components/registration/cash-count-section.tsx (kassedifferencen må være negativ) og src/components/registration/night-report-section.tsx (event, arrangør og lineup forudfyldt fra åbningsdagen og teksten "Tilføj et event først", hvis aftenen ingen events har – serveren kræver et event ved afslutning (data-model.md, Tilstande → Komplet); stemning 1–5 med kommentar, aftenens forløb, problemer og skader med teksten om, at navne og personoplysninger ikke må skrives (Å-13), og noter til opfølgning) på registreringssiden

**Checkpoint**: quickstart V2–V4 består uden afslutning, og T076–T077 er grønne.

---

## Phase 5: User Story 3 – Registrere aftenens udgifter (Priority: P1)

**Goal**: Bookeren registrerer artistudgifter, og manageren registrerer og retter øvrige udgifter,
også efter aftenen (US-20, US-07).

**Independent Test**: quickstart.md V5 trin 1–4.

### Tests for User Story 3

- [X] T085 [P] [US3] Integration test i tests/integration/expenses.test.ts: booker registrerer DJ-honorar og hotel 1.500,00 fordelt på to datoer (to rækker à 750,00 med samme `allocationGroupId`); booker får 403 på kategorien Personale og ser kun artistudgifter i `listExpensesForDay` og `listExpenseCategories`; manager registrerer Personale og en udgift på en afviklet aften; en DJ udskiftes (`updateEvent` med ny lineup og `updateExpense` med nyt honorar); skjulte kategorier og kategorier i gruppen `fixed` giver 422; negative beløb og tekst giver 422; booker får 403 på udgifter på en afsluttet aften, mens manager må; ændringerne står i historikken
- [X] T086 [P] [US3] E2E-test i tests/e2e/us3-udgifter.spec.ts: quickstart V5 trin 1–4 i brugerfladen

### Implementation for User Story 3

- [X] T087 [P] [US3] Opret src/server/repositories/expense.repository.ts (liste for en dag med kategori og DJ, indsæt flere rækker i en transaktion, opdater, slet) og src/server/repositories/expense-category.repository.ts (liste med gruppe- og skjult-filter) (data-model.md: expenses.opening_day_id, expenses.category_id, expenses.amount_ore, expenses.description, expenses.dj_id, expenses.allocation_group_id, expenses.created_by, expenses.updated_by, expense_categories.group, expense_categories.is_hidden)
- [X] T088 [US3] Opret src/server/services/expense.service.ts: `listForDay` (booker kun gruppen `artist`), opret (1–7 datoer, som alle skal være åbningsdage; beløbet fordeles med `splitEvenly` efter dato og får fælles `allocation_group_id`), opdater og slet efter reglerne i data-model.md (afsnittet expenses, Regler i service-laget) og scope.ts, med historik (data-model.md: expenses.category_id, expenses.allocation_group_id, expense_categories.group, expense_categories.is_hidden)
- [X] T089 [US3] Opret src/app/api/[[...route]]/_schemas/expenses.ts og src/app/api/[[...route]]/_controllers/expenses.ts med `listExpensesForDay`, `createExpense`, `updateExpense` og `deleteExpense`, og src/app/api/[[...route]]/_controllers/expense-categories.ts med `listExpenseCategories` (inkl. `includeHidden`; booker kun `artist`)
- [X] T090 [US3] Opret src/app/(app)/aftener/[dato]/udgifter/page.tsx: udgifter pr. kategori med sum og formular med kategori (filtreret efter rolle), beløb, beskrivelse, valgfri DJ og "fordel på flere aftener" (op til 7 åbningsdage); ret og slet

**Checkpoint**: quickstart V5 trin 1–4 består, og T085–T086 er grønne.

---

## Phase 6: User Story 4 – Se overskud eller tab pr. åbningsdag (Priority: P1)

**Goal**: Manageren ser dækningsbidrag og fuldt resultat pr. aften fordelt på poster, alle
åbningsdage i en periode i dashboardet og barsalget pr. gæst (US-01, US-02, US-03, US-11).

**Independent Test**: quickstart.md V5 (resultat) og V6. Integrationstestene seeder tal via
fixtures; E2E-testen bruger skærmene fra US2 og US3.

### Tests for User Story 4

- [X] T091 [P] [US4] Unit tests i tests/unit/result-calc.test.ts: dagsresultatet fra quickstart V5 (7305000 − 2075000 = 5230000; andel 1500000 ved 4 åbningsdage og 1200000 ved 5; fuldt resultat 3730000 → 4030000), tab (fuldt resultat under 0, ellers dækningsbidrag under 0), manglende tal (null og foreløbig med MissingItem-listen, barsalg uden indtægter står som mangler) og periodens totaler fra quickstart V6 (22478225 og 16478225) (data-model.md, Beregnede værdier, Foreløbigt resultat og Periodens totaler)
- [X] T092 [P] [US4] Integration test i tests/integration/results.test.ts: `getResult` og `getPeriodReport` med data fra quickstart V5–V6; posterne summer præcist til dækningsbidrag og fuldt resultat; pr. dag i `getPeriodReport` har 2026-01-30 `barOre` 5173200, `barPerPayingGuestOre` 8622 og `barPerGuestOre` 7664, og 2026-01-17 har `barPerGuestOre` null (US4-scenarie 7); en senere udgift eller rettelse ændrer resultatet ved næste kald; filtrene eventType, organizerId, q og excludeSpecial; en periode over 366 dage giver 422; shift manager og booker får 403
- [X] T093 [P] [US4] Integration test i tests/integration/fixed-costs.test.ts: `createFixedCost` og `getFixedCostsForMonth` (`openingDayCount` og `sharePerDayOre`), samme måned og kategori igen giver 409, kun kategorier i gruppen `fixed` er tilladt, andelene summerer præcist til månedens beløb, en ny åbningsdag i måneden ændrer andelen, og historikposterne har `affects_month`
- [X] T094 [P] [US4] Integration test i tests/integration/sc005-control.test.ts: mindst 10 testaftener med kendte tal (inkl. quickstart V2–V6) giver 0 øre i afvigelse mellem `getResult`, `getPeriodReport` og en uafhængig kontrolberegning i testen (SC-005)
- [X] T095 [P] [US4] E2E-test i tests/e2e/us4-resultat.spec.ts: manageren åbner aftenen fra quickstart V5 og ser resultatet side om side, og dashboardet fra V6 viser KPI-kort, en tabsdag markeret med tekst og ikon og barsalg pr. gæst (76,64 for 2026-01-30 og "mangler" for 2026-01-17) og virker med filteret "Early event"

### Implementation for User Story 4

- [X] T096 [P] [US4] Opret src/server/repositories/fixed-cost.repository.ts med liste for en måned, opret, opdater, slet og antal åbningsdage i måneden (data-model.md: fixed_costs.month, fixed_costs.category_id, fixed_costs.amount_ore, fixed_costs.note, fixed_costs.updated_by)
- [X] T097 [P] [US4] Opret src/server/repositories/report.repository.ts, der for en periode henter indtægter pr. kilde, udgifter pr. kategori og gruppe, gæstetal, events og særlige forhold pr. åbningsdag samt faste udgifter og åbningsdage for de berørte måneder med få forespørgsler (SC-003) (data-model.md: opening_days.special_condition, expense_categories.group, fixed_costs.month)
- [X] T098 [US4] Opret src/server/services/calc/result.ts med `computeDayResult` (omsætning, aftenens udgifter, dækningsbidrag, andel af faste udgifter med `splitEvenly` over månedens åbningsdage sorteret efter dato, fuldt resultat, tab, foreløbig, MissingItem-listen, barsalg og pr. gæst via calc/ratios.ts samt personaleudgift og -andel; `barExpensesOre`, `barResultOre` og `goals` er null eller tomme indtil US8) og `computePeriodTotals` efter data-model.md, Beregnede værdier, Foreløbigt resultat og Periodens totaler, så T091 består
- [X] T099 [US4] Opret src/server/services/fixed-cost.service.ts med `getForMonth`, opret, opdater og slet: måned som `YYYY-MM` i API'et og første dag i måneden i databasen, kun kategorier i gruppen `fixed`, samme måned og kategori igen giver ConflictError, og historikken får `affects_month` (data-model.md: fixed_costs.month, fixed_costs.category_id)
- [X] T100 [US4] Opret src/server/services/result.service.ts med `getResult(date)` og `getPeriodReport(from, to, filtre)` via calc/result.ts; tallene læses ved hvert kald, og perioden er højst 366 dage
- [X] T101 [US4] Opret src/app/api/[[...route]]/_schemas/results.ts, src/app/api/[[...route]]/_controllers/results.ts med `getResult` og `getPeriodReport` og src/app/api/[[...route]]/_controllers/fixed-costs.ts med `getFixedCostsForMonth`, `createFixedCost`, `updateFixedCost` og `deleteFixedCost`
- [X] T102 [P] [US4] Opret src/components/day/result-panel.tsx og vis det for manager i src/app/(app)/aftener/[dato]/page.tsx: omsætning pr. kilde, udgifter pr. kategori, dækningsbidrag, andel af faste udgifter og fuldt resultat side om side, "foreløbig" med listen over manglende tal og barsalg (indebar, udebar, samlet, pr. betalende gæst og pr. gæst)
- [X] T103 [P] [US4] Brug shadcn/ui til dashboardets nøgletalskort og EvilCharts til søjle- og linjediagrammerne i src/components/charts/kpi-cards.tsx (omsætning, udgifter, dækningsbidrag, fuldt resultat, betalende gæster, barsalg pr. gæst og antal tabsdage), src/components/charts/revenue-expense-bar.tsx (stablet entré, bar og garderobe mod aftenens udgifter plus andel pr. åbningsdag) og src/components/charts/result-line.tsx (dækningsbidrag og fuldt resultat over tid)
- [X] T104 [US4] Opret src/components/day-table.tsx (dato, ugedag, events, dækningsbidrag, fuldt resultat, barsalg, barsalg pr. betalende gæst og pr. gæst, "Tab" med tekst og ikon, foreløbig og "mangler") og src/app/(app)/dashboard/page.tsx med filtrene periode (standard indeværende måned), eventtype, arrangør, eventnavn og "udelad særlige forhold", KPI-kort, grafer og tabel – alt fra ét kald til `getPeriodReport` (research R-12)
- [X] T105 [P] [US4] Opret src/app/(app)/faste-udgifter/page.tsx: vælg måned, list, opret, ret og slet faste udgifter og vis antal åbningsdage og andel pr. åbningsdag

**Checkpoint**: quickstart V5–V6 består, og T091–T095 er grønne. P1-kerneværdien er leveret.

---

## Phase 7: User Story 5 – Finde og vurdere tidligere aftener (Priority: P1)

**Goal**: Bookeren søger i aftener, ser en aftens tal og night report samlet, ser nøgletal for
arrangører og DJs og sammenligner aftener (US-21, US-22, US-23, US-24).

**Independent Test**: quickstart.md V7.

### Tests for User Story 5

- [X] T106 [P] [US5] Integration test i tests/integration/search.test.ts: `searchOpeningDays` med organizerId, djId, eventType, q, weekday og excludeSpecial (nyeste først, med events, gæstetal og `nightReportExists`), tom liste, når intet findes, booker ser alle aftener, og shift manager kun sit scope; en aften med gemt night report findes på arrangør (US2-scenarie 9)
- [X] T107 [P] [US5] Integration test i tests/integration/stats-compare.test.ts: `getOrganizerStats` og `getDjStats` (antal aftener, gennemsnitligt antal betalende gæster med én decimal, gennemsnitlig omsætning fra entré og bar, `basedOnSingleNight` og listen over aftener), `compareNights` for lørdage og pr. arrangør med og uden excludeSpecial, forholdstal er null, når gæstetal mangler, og shift manager får 403
- [X] T108 [P] [US5] E2E-test i tests/e2e/us5-soegning.spec.ts: quickstart V7, herunder alle aftener med samme arrangør i én søgning (SC-011) og "Night report mangler"

### Implementation for User Story 5

- [X] T109 [US5] Udvid src/server/repositories/opening-day.repository.ts og src/server/services/opening-day.service.ts med filtrene organizerId, djId, eventType, q (eventnavn), weekday og excludeSpecial (data-model.md: events.organizer_id, events.type, events.name, event_djs.dj_id, opening_days.special_condition)
- [X] T110 [P] [US5] Opret src/server/services/stats.service.ts med nøgletal for arrangør og DJ, listen over deres aftener og `basedOnSingleNight` (FR-025)
- [X] T111 [P] [US5] Opret src/server/services/compare.service.ts med `compareNights` (ugedag og/eller arrangør, periode, excludeSpecial) med gæstetal, entré, barsalg og barsalg pr. gæst via calc/ratios.ts (FR-026, FR-028)
- [X] T112 [US5] Tilføj alle søgeparametre fra kontrakten i src/app/api/[[...route]]/_controllers/opening-days.ts, `getOrganizerStats` og `getDjStats` i src/app/api/[[...route]]/_controllers/directory.ts, og opret src/app/api/[[...route]]/_controllers/reports.ts med `compareNights`
- [X] T113 [P] [US5] Opret src/app/(app)/aftener/page.tsx: søg på dato eller periode, arrangør, DJ, eventnavn og eventtype; resultatet står nyeste først med dato, ugedag, events, gæstetal og markering af særlige forhold, og "Ingen aftener fundet", når listen er tom
- [X] T114 [P] [US5] Opret src/components/day/night-overview.tsx og vis det i src/app/(app)/aftener/[dato]/page.tsx: lineup, arrangør, stemning, problemer, gæstetal og indtægter fra entré og bar samlet, og "Night report mangler", når den ikke findes (FR-024)
- [X] T115 [P] [US5] Opret src/app/(app)/arrangorer/page.tsx, src/app/(app)/arrangorer/[id]/page.tsx, src/app/(app)/djs/page.tsx og src/app/(app)/djs/[id]/page.tsx med lister og nøgletal, teksten "bygger på én aften" og links til aftenerne
- [X] T116 [P] [US5] Opret src/app/(app)/sammenlign/page.tsx: aftener på samme ugedag i en periode eller pr. arrangør side om side med "udelad særlige forhold"

**Checkpoint**: quickstart V7 består, og T106–T108 er grønne. Alle P1-stories er færdige.

---

## Phase 8: User Story 6 – Komplet og sporbar registrering (Priority: P2)

**Goal**: Shift manageren ser, hvad der mangler, og afslutter aftenen. Manageren ser, hvem der har
registreret og rettet tal og hvornår (US-17, US-18, US-06).

**Independent Test**: quickstart.md V8 og "Afslut aften" i V2.

### Tests for User Story 6

- [X] T117 [P] [US6] Integration test i tests/integration/closing.test.ts: quickstart V8 – `closeOpeningDay` på en ufuldstændig aften giver 409 med `missing` (gæstetal og night report); en aften uden events giver 409 med `no_event`; aftenen fra quickstart V2 (garderobe `missing` med begrundelse) kan afsluttes; `getCompleteness` viser blokerende og ikke-blokerende punkter; efter udfyldning lykkes afslutningen med `closedBy` og `closedAt`; en rettelse før afslutning ændrer resultatet med det samme; efter afslutning får shift manager 403, og manager kan rette
- [X] T118 [P] [US6] Integration test i tests/integration/history.test.ts: hver skrivende operation i API'et giver historikposter med bruger og tidspunkt og rettelser med gammel og ny værdi (SC-008); `getHistory` viser datoens poster og ændringer i samme måned, der påvirker andelen af faste udgifter, nyeste først; shift manager og booker får 403
- [X] T119 [P] [US6] E2E-test i tests/e2e/us6-afslutning.spec.ts: quickstart V8 og "Afslut aften" fra V2 i brugerfladen

### Implementation for User Story 6

- [X] T120 [US6] Opret src/server/services/closing.service.ts med `getCompleteness` (MissingItem-koderne fra kontrakten; `blocksClosing` efter data-model.md, Tilstande → Komplet: true for `revenue_not_registered`, `guest_counts_incomplete`, `cash_count_incomplete`, `night_report_incomplete` og `no_event`, false for `revenue_missing`, `no_staff_expense` og `fixed_costs_not_registered`) og `closeOpeningDay` (ConflictError med `missing`, ellers afsluttet med historikpost `close`) (data-model.md: opening_days.status, opening_days.closed_by, opening_days.closed_at)
- [X] T121 [P] [US6] Opret src/server/services/history.service.ts med `getHistory(date, limit, offset)` med brugernavne og formaterede værdier (data-model.md: audit_log.opening_day_date, audit_log.affects_month, audit_log.occurred_at)
- [X] T122 [US6] Opret src/app/api/[[...route]]/_controllers/closing.ts med `getCompleteness` og `closeOpeningDay` og src/app/api/[[...route]]/_controllers/history.ts med `getHistory`
- [X] T123 [US6] Opret src/components/registration/completeness-panel.tsx ("Hvad mangler" og "Afslut aften" med bekræftelse) på registreringssiden src/app/(app)/aftener/[dato]/registrering/page.tsx; efter afslutning står aftenen som afsluttet og skrivebeskyttet for shift manager
- [X] T124 [P] [US6] Opret src/app/(app)/aftener/[dato]/historik/page.tsx med tidspunkt, bruger, handling, felt og gammel → ny værdi (beløb formateret) og markering af ændringer i månedens andel

**Checkpoint**: quickstart V8 og V2 (med afslutning) består, og T117–T119 er grønne.

---

## Phase 9: User Story 7 – Planlægge aftener og sammenligne retvisende (Priority: P2)

**Goal**: Bookeren opretter kommende aftener med lineup og markerer særlige forhold. Manageren
sammenligner før og efter en ændring og ser grundlag for bemanding (US-19, US-25, US-04, US-12).

**Independent Test**: quickstart.md V10.

### Tests for User Story 7

- [X] T125 [P] [US7] Integration test i tests/integration/planning.test.ts: booker opretter en kommende aften med eksisterende arrangør og lineup; shift manager får 403, før datoen er nået; `getOpeningDay` giver forudfyldt event, arrangør og lineup; et særligt forhold (også sat af booker på en afsluttet aften) vises i `searchOpeningDays` og `getPeriodReport` og udelades med excludeSpecial; `deleteOpeningDay` virker kun for planlagte dage uden registreringer (ellers 409), og shift manager får 403
- [X] T126 [P] [US7] Integration test i tests/integration/before-after-staffing.test.ts: `compareBeforeAfter` for lørdage med tallene fra quickstart V10 (1 aften før og 2 efter med gennemsnit og entrépris) og `getStaffingReport` (personaleandel 80,4 % for 2026-01-24), med og uden excludeSpecial; shift manager og booker får 403
- [X] T127 [P] [US7] E2E-test i tests/e2e/us7-planlaegning.spec.ts: quickstart V10

### Implementation for User Story 7

- [X] T128 [US7] Tilføj sletning i src/server/services/opening-day.service.ts efter data-model.md, Tilstande → Åbningsdag (ConflictError ved registreringer; historikpost med `affects_month`) og `deleteOpeningDay` i src/app/api/[[...route]]/_controllers/opening-days.ts (data-model.md: opening_days.status)
- [X] T129 [P] [US7] Udvid src/server/services/compare.service.ts med `compareBeforeAfter` (to perioder for én ugedag: antal aftener, gennemsnitligt gæstetal, gennemsnitlig omsætning fra entré og bar og gældende entrépris) og `getStaffingReport` (gæstetal, barsalg, personaleudgift og personaleandel) (FR-027, FR-029)
- [X] T130 [US7] Tilføj `compareBeforeAfter` og `getStaffingReport` i src/app/api/[[...route]]/_controllers/reports.ts
- [X] T131 [P] [US7] Opret src/components/day/special-condition-editor.tsx og en knap til at slette en planlagt aften (med bekræftelse) i src/app/(app)/aftener/[dato]/page.tsx, og vis særlige forhold som badge i src/components/day-table.tsx og i søgelisten (FR-006)
- [X] T132 [P] [US7] Udvid src/components/forms/opening-day-form.tsx med søgbare valg af eksisterende arrangører og DJs (command/popover) og "opret ny", så navne staves ens (FR-005)
- [X] T133 [US7] Tilføj fanerne "Før/efter" og "Bemanding" (kun manager) i src/app/(app)/sammenlign/page.tsx

**Checkpoint**: quickstart V10 består, og T125–T127 er grønne.

---

## Phase 10: User Story 8 – Udvidet styring (Priority: P3)

**Goal**: Manageren styrer kategorier, sætter mål pr. ugedag, trækker en måned ud som CSV og ser
barens resultat (US-08, US-09, US-10, US-13).

**Independent Test**: quickstart.md V11.

### Tests for User Story 8

- [X] T134 [P] [US8] Integration test i tests/integration/categories.test.ts: en ny kategori kan bruges med det samme; `deleteExpenseCategory` for en brugt eller seedet kategori giver 409 "Kategorien er brugt og kan kun skjules"; en skjult kategori kan ikke vælges til nye udgifter, og gamle udgifter beholder den
- [X] T135 [P] [US8] Integration test i tests/integration/goals.test.ts: `replaceGoals` og `listGoals`; `getPeriodReport` sætter `belowGoal` og `getResult` `goals` kun, når der er mål (quickstart V11: 520 betalende under målet 550); en tom liste fjerner alle mål
- [X] T136 [P] [US8] Integration test i tests/integration/export.test.ts: `exportMonth` giver UTF-8 med BOM, semikolon, decimalkomma, én linje pr. åbningsdag og en totallinje med kolonnerne fra kontrakten, `Content-Disposition` med natklubben-2026-01.csv, og totallinjen svarer til `getPeriodReport` for måneden
- [X] T137 [P] [US8] Integration test i tests/integration/bar-result.test.ts: barens resultat 47.910,25 for aftenen med 15.000,00 i gruppen `bar` (quickstart V11), og uden barudgifter er `barResultOre` null (FR-034)

### Implementation for User Story 8

- [X] T138 [US8] Udvid src/server/repositories/expense-category.repository.ts, opret src/server/services/expense-category.service.ts (opret, omdøb, skjul og slet kun ubrugte og ikke-seedede, ellers ConflictError, med historik) og tilføj `createExpenseCategory`, `updateExpenseCategory` og `deleteExpenseCategory` i src/app/api/[[...route]]/_controllers/expense-categories.ts (data-model.md: expense_categories.name, expense_categories.is_hidden, expense_categories.is_system)
- [X] T139 [US8] Opret src/server/db/schema/goals.ts med tabellen goals (data-model.md: goals.id, goals.weekday, goals.metric, goals.target, goals.updated_by, goals.created_at, goals.updated_at), eksportér den i src/server/db/schema/index.ts og generér drizzle/0002_maal.sql med `npm run db:generate -- --name maal`
- [X] T140 [US8] Opret src/server/repositories/goal.repository.ts, src/server/services/goal.service.ts (list og erstat alle i én transaktion med historik) og src/app/api/[[...route]]/_controllers/goals.ts med `listGoals` og `replaceGoals`
- [X] T141 [US8] Udfyld `belowGoal` i `getPeriodReport` og `goals` i `getResult` ud fra målene i src/server/services/calc/result.ts og src/server/services/result.service.ts (data-model.md: goals.weekday, goals.metric, goals.target)
- [X] T142 [US8] Beregn `barExpensesOre` og `barResultOre` i src/server/services/calc/result.ts efter data-model.md, Beregnede værdier (Barens resultat), og vis barens resultat eller "Barudgifter mangler" i src/components/day/result-panel.tsx (FR-034)
- [X] T143 [US8] Opret src/server/services/export.service.ts (CSV-rækker og totallinje via `computePeriodTotals`, UTF-8 med BOM, semikolon, decimalkomma og én kolonne pr. udgiftskategori) og tilføj `exportMonth` i src/app/api/[[...route]]/_controllers/reports.ts
- [X] T144 [P] [US8] Opret src/app/(app)/indstillinger/kategorier/page.tsx (opret, omdøb, skjul, vis og slet ubrugte) og src/app/(app)/indstillinger/maal/page.tsx (mål pr. ugedag for betalende gæster, dækningsbidrag og fuldt resultat)
- [X] T145 [US8] Vis "under mål" i src/components/day-table.tsx og tilføj knappen "Eksportér måned" i src/app/(app)/dashboard/page.tsx

**Checkpoint**: quickstart V11 består, og T134–T137 er grønne.

---

## Phase 11: Polish og tværgående krav

**Purpose**: Klar til drift (constitution V, SC-003, SC-009, SC-010).

- [X] T146 Slå fuldstændighedstjekket til i tests/contract/openapi-contract.test.ts: alle 54 operationer i contracts/openapi.yaml skal findes i det genererede dokument
- [X] T147 [P] Opret scripts/perf.ts, der opretter 156 åbningsdage med indtægter, gæstetal og udgifter via API'et mod den kørende stak, måler `getResult` og `getPeriodReport` 10 gange hver, fejler over 2 sekunder og skriver test-results/perf.json (SC-003)
- [X] T148 [P] Opret scripts/backup.sh, scripts/backup.ps1, scripts/restore.sh og scripts/restore.ps1 med kommandoerne fra quickstart.md V13 (research R-17)
- [X] T149 [P] Gennemfør og dokumentér OWASP Top 10-gennemgangen (A01–A10) i docs/security-review.md med fund og rettelser, indtil der er 0 åbne fund (constitution IV, SC-010)
- [X] T150 [P] Opdater README.md med kort start-, test- og backupvejledning og links til specs/001-resultat-pr-aften/quickstart.md, plan.md og contracts/
- [X] T151 Gennemgå tilgængeligheden i `src/app/(app)/**` og `src/components/**`: labels på felter, fokusrækkefølge, tastaturbetjening, kontrast, og at tab og "mangler" aldrig kun vises med farve
- [X] T152 Kør quickstart.md V1–V13 på en ren maskine og gem resultatet pr. scenarie, ydelsesmålingen fra T147 og datoen for den afprøvede gendannelse i docs/testresultater.md (SC-009)
- [ ] T153 Gennemfør brugertesten med én testperson pr. rolle (SC-002: hel aften på højst 10 minutter målt med stopur; SC-004: hovedopgaven uden hjælp efter højst 10 minutters introduktion) og dokumentér den i docs/brugertest.md
- [ ] T154 Afsluttende kontrol: alle test er grønne i CI, branch protection på main kræver jobbene test og e2e, der er 0 kendte åbne fejl, `git check-ignore .env` udskriver `.env`, og der er ingen hemmeligheder i docker-compose.yml, .env.example eller git-historikken (SC-010, quickstart.md afsnit 8)

---

## Phase 12: Demodata

**Purpose**: En tom installation kan fyldes med realistiske, opdigtede data, så alle skærme
(dashboard, aftener, resultat, statistik, hvad mangler, planlægning) kan vises og afprøves uden at
taste en hel sæson ind. Demodata er slået fra som standard og indsættes kun i en database uden
åbningsdage.

- [X] T155 Opret src/server/db/demo-seed.ts med `seedDemo(db, { today, password })`, der deterministisk indsætter demobrugere (én pr. rolle og én deaktiveret), arrangører, DJ'er, ekstra udgiftskategorier (`bar`, `staff`, `other`, `fixed`), åbningsdage torsdag–lørdag i de seneste tre hele måneder og indeværende måned (afsluttede og komplette, med indtægter, gæstetal, kasseopgørelse, night report og udgifter), de seneste aftener som planlagte og ufuldstændige, kommende planlagte aftener, faste udgifter pr. måned og mål for torsdag–lørdag. Springer over, hvis der findes åbningsdage (data-model.md: alle tabeller undtagen audit_log og sessions)
- [X] T156 Kør `seedDemo` fra src/instrumentation.ts efter seed og første manager, når `SEED_DEMO_DATA=true`, og tilføj `SEED_DEMO_DATA` og `DEMO_USER_PASSWORD` i docker-compose.yml og .env.example (research R-05)
- [X] T157 [P] Integration test i tests/integration/demo-seed.test.ts: alle afsluttede demodage er komplette ifølge `getCompleteness`, de ufuldstændige kan ikke afsluttes, beløb og gæstetal overholder databasens CHECK-regler, og en ny kørsel indsætter intet
- [X] T158 [P] Beskriv demodata i README.md og quickstart.md (afsnit 5): hvordan de slås til, hvilke brugere der oprettes, og at de ikke må bruges i drift

---

## Phase 13: Night report for shift manageren

- [ ] T159 [US2] Opret en selvstændig side til shift managerens night report for den valgte åbningsdag. Link til siden fra aftenens registrering, og genbrug rapportformularen, API'et og de eksisterende adgangsregler.

**Acceptkriterium** — På mobil og desktop kan shift manageren åbne rapporten fra en valgt aften, se datoen og eventuelle tidligere indtastninger, udfylde formularen og gemme. Når siden åbnes igen, vises de gemte værdier for samme aften.

---

## Dækning af P1-acceptkriterier (constitution V)

| Story | Scenarier i spec.md | Test |
| --- | --- | --- |
| US1 | 1–3 | T067, T068, T069 |
| US2 | 1–4, 6, 7, 9 (dato), 10 | T076 |
| US2 | 9 (arrangør) | T106 |
| US2 | 2, 3, 5 (brugerfladen) | T077 |
| US2 | 8 (forudfyldt night report) | T033, T125 |
| US3 | 1–5 | T085, T086 (resultatet efter en senere udgift i T092) |
| US4 | 1–8 | T091, T092, T094, T095 |
| US5 | 1–3, 9 | T106 |
| US5 | 4–9 | T107, T108 |

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: Ingen afhængigheder.
- **Foundational (Phase 2)**: Kræver Setup og blokerer alle stories.
- **User stories (Phase 3–10)**: Kræver Foundational. Rækkefølgen følger prioriteten (P1 → P2 →
  P3), jf. constitution I. P2 og P3 begynder først, når checkpointet for alle P1-stories (US1–US5)
  er grønt.
- **Polish (Phase 11)**: Kræver de stories, der skal leveres. T146 kræver alle stories.

### User Story Dependencies

| Story | Kan begynde efter | Bemærkning |
| --- | --- | --- |
| US1 (P1) | Foundational | – |
| US2 (P1) | Foundational | Manuel test med flere roller kræver brugeradministrationen fra US1. Integrationstest opretter brugere direkte. |
| US3 (P1) | Foundational | – |
| US4 (P1) | Foundational | E2E-testen bruger skærmene fra US2 og US3. Integrationstest seeder tal via fixtures. |
| US5 (P1) | Foundational | – |
| US6 (P2) | US2 og alle P1-stories | Udvider registreringssiden. |
| US7 (P2) | US2, US4, US5 og alle P1-stories | Bruger opening-day-form, dagstabellen, reports.ts, compare.service og sammenlign-siden. |
| US8 (P3) | US3, US4, US5 og alle P1-stories | Bruger kategorierne, resultatberegningen, dashboardet og reports.ts. |

### Within Each User Story

- Testene skrives først og skal fejle.
- Repositories → services → controllere → sider.
- Historikken skrives i samme transaktion som ændringen fra første registrering (NF-03).
- Storyen er færdig, når dens quickstart-scenarie og test består.

### Parallel Opportunities

- Setup: T004–T012 kan køres parallelt efter T001–T003 (T003 og T008 ændrer begge package.json).
- Foundational: skemafilerne T014–T018, testene T023–T033, serverkernen T034–T039, T050–T053 og
  T055 samt de [P]-markerede opgaver i API- og brugerfladegrupperne (T057–T058, T061–T063 og
  T065–T066) kan køres parallelt inden for hver gruppe.
- Efter Foundational kan US1, US2, US3, US4 og US5 bygges parallelt af forskellige gruppemedlemmer.

---

## Parallel Example per story

```bash
# US1: test og sider
Task: "T067 tests/integration/access-matrix.test.ts"
Task: "T068 tests/integration/users.test.ts"
Task: "T069 tests/e2e/us1-adgang.spec.ts"
Task: "T073 src/app/(app)/skift-adgangskode/page.tsx"   # efter T072
Task: "T074 src/app/(app)/indstillinger/brugere/page.tsx"  # efter T072

# US2: test, repositories og formular
Task: "T076 tests/integration/registration.test.ts"
Task: "T077 tests/e2e/us2-registrering.spec.ts"
Task: "T078 src/server/repositories/revenue.repository.ts"
Task: "T079 guest-count-, cash-count- og night-report.repository.ts"
Task: "T082 src/components/forms/opening-day-form.tsx og aftener/ny/page.tsx"

# US3: test og repositories
Task: "T085 tests/integration/expenses.test.ts"
Task: "T086 tests/e2e/us3-udgifter.spec.ts"
Task: "T087 expense.repository.ts og expense-category.repository.ts"

# US4: test, repositories og komponenter
Task: "T091 … T095 (fem testfiler)"
Task: "T096 fixed-cost.repository.ts"
Task: "T097 report.repository.ts"
Task: "T102 result-panel.tsx"  # efter T101
Task: "T103 charts/*.tsx"
Task: "T105 faste-udgifter/page.tsx"  # efter T101

# US5: services og sider
Task: "T110 stats.service.ts"
Task: "T111 compare.service.ts"
Task: "T113 aftener/page.tsx"   # efter T112
Task: "T114 night-overview.tsx"
Task: "T115 arrangorer- og djs-sider"
Task: "T116 sammenlign/page.tsx"

# US6: test og historik
Task: "T117 closing.test.ts"
Task: "T118 history.test.ts"
Task: "T121 history.service.ts"
Task: "T124 historik/page.tsx"  # efter T122

# US7: test og brugerflade
Task: "T125 planning.test.ts"
Task: "T126 before-after-staffing.test.ts"
Task: "T129 compare.service.ts"
Task: "T131 special-condition-editor.tsx"
Task: "T132 opening-day-form.tsx"

# US8: test
Task: "T134 categories.test.ts"
Task: "T135 goals.test.ts"
Task: "T136 export.test.ts"
Task: "T137 bar-result.test.ts"
```

---

## Implementation Strategy

### MVP først (US1 + US2)

1. Phase 1 og Phase 2.
2. US1 (adgang) og US2 (registrering).
3. **Stop og valider** med quickstart V1–V4: systemet erstatter night reporten på mail.

### Inkrementel levering

1. US3 og US4 → overskud eller tab pr. aften og dashboard (V5–V6). Det er projektets kerneværdi.
2. US5 → søgning og sammenligning (V7). Dermed er alle P1-stories færdige.
3. US6 og US7 (P2) og derefter US8 (P3). Gruppen har besluttet, at alle stories skal leveres inden
   afleveringsfristen 16/12.
4. Phase 11: alle opgaver T146–T154. Det kræves, før løsningen er klar til drift, og T153 er
   beviset for constitution VI (NF-04). T147–T150 kan begynde, så snart P1 er færdig, så ydelse,
   backup og sikkerhed ikke venter til sidst.

### Parallel Team Strategy

1. Hele gruppen laver Setup og Foundational sammen.
2. P1 først (constitution I): person 1 tager US1 og derefter US5. Person 3 tager US3 og derefter
   beregning og API i US4 (T091–T094 og T096–T101). Person 2 tager US2 og derefter brugerfladen i
   US4 (T095 og T102–T105), når T101 er færdig.
3. Når checkpointet for US1–US5 er grønt: person 2 tager US6, person 1 tager US7, og person 3 tager
   US8. Opgaverne i Phase 11 fordeles, efterhånden som nogen bliver ledige.

---

## Notes

- **[P]** = andre filer og ingen afhængighed til ufærdige opgaver.
- Arbejd på branchen `001-resultat-pr-aften`, commit efter hver opgave eller logisk gruppe, og
  merge til `main` via pull request med grøn CI (constitution, Arbejdsgang).
- Testdata er anonyme (Crew A, DJ Alfa …). Navne fra de rigtige night reports må ikke bruges.
- Ændres API'et, opdateres contracts/openapi.yaml i samme pull request, og typerne genereres igen
  (T059).
- Gem de vigtigste prompts og AI-forslag løbende til rapportens metodeafsnit (constitution).
