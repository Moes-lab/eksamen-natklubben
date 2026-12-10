# Sikkerhedsgennemgang – OWASP Top 10:2025

| | |
| --- | --- |
| Opgave | T149 (constitution IV, SC-010) |
| Dato | 10. december 2026 |
| Omfang | Hele løsningen: siderne (Next.js), REST-API'et under `/api/v1` (Hono), databasen (PostgreSQL 17) og driften med Docker Compose |
| Grundlag | [OWASP Top 10:2025](https://owasp.org/Top10/2025/0x00_2025-Introduction/) |
| Resultat | 5 fund (F1–F5), alle rettet og holdt fast af automatiske test. **0 åbne fund.** 6 accepterede risici med begrundelse (R1–R6). |

## Metode

1. Kodegennemgang kategori for kategori (A01–A10) ud fra OWASP's beskrivelse af hver kategori.
2. Automatiske test, der holder rettelserne fast:
   - [tests/integration/security.test.ts](../tests/integration/security.test.ts): Subresource Integrity, CSRF-tjekket og sikkerhedsloggen (13 test).
   - [tests/integration/access-matrix.test.ts](../tests/integration/access-matrix.test.ts): adgangsmatricen for alle operationer og alle roller, genereret fra OpenAPI-dokumentet.
   - [tests/integration/auth.test.ts](../tests/integration/auth.test.ts): login, lås, sessioner og adgangskoder.
   - [tests/e2e/sikkerhed.spec.ts](../tests/e2e/sikkerhed.spec.ts): sikkerhedsheadere på siderne og API'et mod den kørende stak.
3. `npm audit` af produktions- og udviklingsafhængigheder.
4. Kørsel af quickstart V1–V13 mod en container-stak bygget som i drift (T152). Kørslen fandt F5.

## Fund og rettelser

| ID | Kategori | Fund | Rettelse | Test | Status |
| --- | --- | --- | --- | --- | --- |
| F1 | A03, A08 | Swagger UI (`/api/v1/docs`) blev hentet fra et CDN uden låst version og uden integritetstjek. En ændret fil på CDN'et ville køre med brugerens session. | Versionen er låst til `swagger-ui-dist@5.36.0`, og script og stylesheet har SHA-384 `integrity` og `crossorigin` ([_hono.ts](../src/app/api/%5B%5B...route%5D%5D/_hono.ts)). En ændret fil bliver afvist af browseren. | security.test.ts: "Swagger UI loads pinned files with Subresource Integrity" | Rettet |
| F2 | A09 | Login, fejlede login, låste konti, nægtet adgang og afviste CSRF-forsøg blev ikke logget. Fx kunne gætteri på adgangskoder ikke opdages bagefter. | `logSecurityEvent` ([security-log.ts](../src/server/services/security-log.ts)) skriver én linje pr. hændelse med tidspunkt og mærket `[security]`. Aldrig adgangskoder, tokens eller cookies. Kontroltegn bliver til `?`, så en værdi ikke kan forfalske en loglinje. | security.test.ts: "security events are logged without secrets" (7 test) | Rettet |
| F3 | A02 | Siderne sendte ingen sikkerhedsheadere og afslørede frameworket med `X-Powered-By: Next.js`. | CSP, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, `Permissions-Policy` og `Cross-Origin-Opener-Policy` på alle sider og `poweredByHeader: false` ([next.config.ts](../next.config.ts)). API'et havde i forvejen Hono's `secureHeaders()`. | sikkerhed.spec.ts (2 test) | Rettet |
| F4 | A09 | Docker-loggen havde ingen grænse, så loggen (også sikkerhedsloggen) kunne fylde disken over tid. En fuld disk stopper også databasen. | `json-file` med højst 3 filer à 10 MB pr. service ([docker-compose.yml](../docker-compose.yml)). | `docker inspect` på verify-stakken viser `max-file: 3`, `max-size: 10m` for app og db | Rettet |
| F5 | A01 | CSRF-tjekket afviste ændrende anmodninger uden body fra andre klienter end browseren, når appen kørte i containeren. Hono sammenlignede `Origin` med `http://0.0.0.0:3000`, den adresse serveren selv ser, og ikke den adresse brugerne bruger. Tjekket fejlede lukket (afviste for meget), så beskyttelsen var ikke svækket, men fx scripts og ældre browsere uden `Sec-Fetch-Site` blev afvist. | `isOwnOrigin` sammenligner `Origin` med den offentlige host: `X-Forwarded-Host` bag en reverse proxy, ellers `Host` ([_hono.ts](../src/app/api/%5B%5B...route%5D%5D/_hono.ts)). | security.test.ts: "the CSRF check knows the app's public origin" (5 test) | Rettet |

## Gennemgang pr. kategori

### A01:2025 Broken Access Control

- Hver operation erklærer sine roller (`x-roles`) eller `x-public` ét sted. Den samme erklæring giver både middleware (`requireAuth`, `requireRole`) og OpenAPI-dokumentet ([define-route.ts](../src/app/api/%5B%5B...route%5D%5D/_middleware/define-route.ts)).
- Regler, der afhænger af data, ligger i [scope.ts](../src/server/services/scope.ts). Fx må vagtansvarlig kun ændre planlagte aftener til og med driftsdatoen, og kun en manager må ændre en afsluttet aften.
- Adgangsmatricen testes for alle operationer og alle roller ud fra det genererede OpenAPI-dokument (access-matrix.test.ts).
- CSRF bremses af `hono/csrf` med eget origin-tjek og en session-cookie med `SameSite=Lax`. Se fund F5.
- API-dokumentationen (`/api/v1/docs` og `/api/v1/openapi.json`) kræver login.
- Nægtet adgang (403) logges med bruger, rolle, metode og sti (F2).

### A02:2025 Security Misconfiguration

- Sikkerhedsheadere er sat på siderne og API'et, og `X-Powered-By` sendes ikke. Se fund F3.
- Databasen har ingen udgivet port, så kun appen kan nå den ([docker-compose.yml](../docker-compose.yml)).
- App-containeren kører som ikke-root-brugeren `nextjs` ([Dockerfile](../Dockerfile)).
- Hemmeligheder kommer fra `.env`, og Compose stopper, hvis én mangler (`${VAR:?}`). `.env` er git-ignoreret, og det kontrolleres i T154.
- Fejlsvar er `application/problem+json` uden stack traces ([problem.ts](../src/app/api/%5B%5B...route%5D%5D/_middleware/problem.ts)).
- Der er ingen standardkonti. Den første manager oprettes fra miljøvariabler og skal skifte adgangskode ved første login.

### A03:2025 Software Supply Chain Failures

- Afhængighederne er låst i `package-lock.json`, og Docker-buildet bruger `npm ci`.
- Drifts-imaget indeholder kun Next.js' standalone-output, dvs. de sporede produktionsafhængigheder. Udviklingsværktøjer er ikke med.
- `npm audit` 10. december 2026: produktion 0. Alle afhængigheder giver 11 moderate, alle i udviklingsværktøjer (R2).
- Swagger UI hentes med låst version og Subresource Integrity. Se fund F1.
- Skrifttyperne hentes ved build (`next/font`) og serveres fra appen selv (CSP `font-src 'self'`).

### A04:2025 Cryptographic Failures

- Adgangskoder hashes med Argon2id (`@node-rs/argon2`) og skal være 12–128 tegn ([password.ts](../src/server/auth/password.ts)).
- Session-tokens er 32 tilfældige bytes (`crypto.randomBytes`), og databasen gemmer kun SHA-256-hashen ([token.ts](../src/server/auth/token.ts)). Et læk af sessionstabellen giver altså ingen brugbare tokens.
- Session-cookien er `HttpOnly` og `SameSite=Lax`, og den er `Secure`, når `COOKIE_SECURE=true` (i drift).
- HTTPS i drift håndteres af en reverse proxy (R3).

### A05:2025 Injection

- SQL går gennem Drizzle ORM med parametrerede forespørgsler. Der er ingen `sql.raw` og ingen sammensatte SQL-strenge.
- Alle request-bodies, stiparametre og query-parametre valideres med Zod-skemaerne fra OpenAPI-kontrakten. Ugyldigt input giver 422 med feltfejl.
- React escaper al tekst. De eneste `dangerouslySetInnerHTML` er diagrammernes CSS, og den bygges af faste konstanter i koden, aldrig af brugerdata.
- CSV-eksport: tekst, der begynder med `=`, `+`, `-`, `@`, tab eller linjeskift, får en apostrof foran, så et regneark ikke læser den som en formel ([export.service.ts](../src/server/services/export.service.ts)).
- Log: kontroltegn bliver til `?` i sikkerhedsloggen (F2).

### A06:2025 Insecure Design

- Roller og dataområder blev designet i spec og kontrakt ([contracts/README.md](../specs/001-resultat-pr-aften/contracts/README.md)), før koden blev skrevet.
- En afsluttet aften er låst. Kun en manager kan ændre den, og alle ændringer skrives i historikken med før- og efterværdi og hvem der ændrede (audit-log.test.ts).
- Beløb er heltal i øre, så der er ingen afrundingsfejl, og databasen har check-constraints.
- Den sidste aktive manager kan ikke deaktiveres eller miste rollen ([user.service.ts](../src/server/services/user.service.ts)).
- Trusselsbillede: en intern app for én natklub med få brugere. De største risici er forkerte tal, uautoriserede ændringer og overtagne konti. De dækkes af A01, A07 og A08.

### A07:2025 Authentication Failures

- Ukendt bruger og forkert adgangskode giver samme fejltekst. Ved ukendt bruger tjekkes en dummy-hash, så svartiden heller ikke afslører brugernavne ([auth.service.ts](../src/server/services/auth.service.ts)).
- 5 fejlede login låser kontoen i 15 minutter, og svaret er 429 med `Retry-After`.
- Startadgangskoder skal skiftes ved første login, og en adgangskode er mindst 12 tegn.
- Sessioner:
  - De udløber efter 12 timers inaktivitet, og logout sletter sessionen.
  - Deaktivering og en ny adgangskode fra manageren afslutter alle brugerens sessioner.
  - Når brugeren selv skifter adgangskode, logges de andre sessioner ud.
- Inaktive brugere kan ikke logge ind.

### A08:2025 Software or Data Integrity Failures

- Swagger UI har Subresource Integrity (F1).
- Historikken viser hver ændring med før- og efterværdi og hvem der ændrede.
- Backup og gendannelse sker med scripts (T148) og er afprøvet. Se V13 i [testresultater.md](testresultater.md).
- CI kører testene før merge til `main` (T154).
- Der deserialiseres ingen usikre data: kun JSON, og det valideres med Zod.

### A09:2025 Security Logging & Alerting Failures

- Sikkerhedsloggen (F2) skriver én linje pr. hændelse:
  - login ok
  - fejlet login, med forsøg x/5
  - ukendt bruger, uden det indtastede navn, fordi det kan være en adgangskode skrevet i det forkerte felt
  - låst konto og forsøg på en låst konto
  - nægtet adgang, med bruger, rolle, metode og sti
  - afvist CSRF-forsøg
- Uventede fejl logges kun med fejlbeskeden, aldrig med request-body.
- Loggen gemmes med rotation (F4). Hændelserne findes med `docker compose logs app | grep "\[security\]"`.
- Der er ingen automatisk alarmering (R4).

### A10:2025 Mishandling of Exceptional Conditions

- Én central fejlhåndtering ([problem.ts](../src/app/api/%5B%5B...route%5D%5D/_middleware/problem.ts)):
  - Domænefejl giver 401, 403, 404, 409, 422 eller 429 med dansk tekst.
  - Hvis databasen er nede, svarer API'et 503 "Databasen svarer ikke lige nu. Prøv igen om lidt." Det er afprøvet i V12.
  - En unik-konflikt giver 409.
  - Alt andet giver 500 uden detaljer.
- Ændringer, der rører flere tabeller, kører i én transaktion og rulles tilbage ved fejl.
- Brugerfladen viser en fejl med en "Prøv igen"-knap i stedet for at gå i stå.
- Ved tvivl afvises anmodningen (fejl lukker), fx ved ukendt origin eller manglende session.

## Accepterede risici

| ID | Risiko | Hvorfor den accepteres | Afbødning |
| --- | --- | --- | --- |
| R1 | CSP'en tillader inline-scripts (`'unsafe-inline'`). | En nonce kræver, at hver side renderes pr. anmodning. Det udelukker Cache Components og partial prerendering, så Next.js' CSP-vejledning bruger denne form uden nonces. | React escaper al tekst, og intet brugerindhold renderes som HTML. Resten af CSP'en er stram: `default-src 'self'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'` og `connect-src 'self'`. |
| R2 | 11 moderate sårbarheder i udviklingsværktøjer (se næste afsnit). | Ingen af pakkerne er i drifts-imaget. esbuild-fejlen kræver en kørende esbuild-udviklingsserver, som projektet ikke bruger. | `npm audit --omit=dev` giver 0. Pakkerne opdateres, når `drizzle-kit` og `testcontainers` udgiver rettede versioner. |
| R3 | HTTPS håndteres uden for dette repo af en reverse proxy. | Driftsvalg: appen kører bag Natklubbens proxy, og `upgrade-insecure-requests` ville bryde `http://localhost` under udvikling. | `COOKIE_SECURE` er påkrævet i Compose og skal være `true` i drift, så session-cookien kun sendes over HTTPS. |
| R4 | Ingen automatisk alarm ved sikkerhedshændelser. | Lille organisation med få brugere. En overvågningsplatform er uden for projektets omfang. | Hændelserne logges med `[security]` og gemmes med rotation (F2, F4). |
| R5 | Låsen efter 5 fejlede login er pr. konto, så en angriber kan låse en bruger ude i 15 minutter. | Lås pr. IP-adresse er upålidelig bag en proxy, og med få brugere er risikoen lille. | Manageren kan sætte en ny startadgangskode, som også ophæver låsen. Låsningen logges (F2). |
| R6 | CSRF-tjekket stoler på `X-Forwarded-Host`. | Det er nødvendigt for at kende den offentlige adresse bag proxyen (F5). | En side på et andet site kan ikke sætte headeren uden en CORS-preflight, og API'et besvarer aldrig preflights. Browsere sender desuden `Sec-Fetch-Site`, og cookien er `SameSite=Lax`. |

## Afhængigheder (npm audit 10. december 2026)

`npm audit --omit=dev`: **0 sårbarheder**.

`npm audit` (inkl. udvikling): 11 moderate, 0 high, 0 critical. Alle kommer gennem to udviklingsværktøjer:

| Kommer fra | Pakker | Bruges til |
| --- | --- | --- |
| `drizzle-kit` | `esbuild`, `@esbuild-kit/core-utils`, `@esbuild-kit/esm-loader` | Generering af migrationer under udvikling |
| `@testcontainers/postgresql` | `testcontainers`, `archiver`, `archiver-utils`, `zip-stream`, `glob`, `minimatch` | Test-databasen i integrationstestene |

## Sådan gentages gennemgangen

```bash
npx vitest run tests/integration/security.test.ts tests/integration/access-matrix.test.ts tests/integration/auth.test.ts
E2E_BASE_URL=http://localhost:3000 npx playwright test tests/e2e/sikkerhed.spec.ts
npm audit --omit=dev
docker compose logs app | grep "\[security\]"
```
