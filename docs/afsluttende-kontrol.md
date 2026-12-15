# Afsluttende kontrol (T154)

| | |
| --- | --- |
| Opgave | T154 – afsluttende kontrol før idriftsættelse (SC-010 og [quickstart.md](../specs/001-resultat-pr-aften/quickstart.md) afsnit 8) |
| Dato | 10.12.2026 og 15.12.2026 |
| Status | **Bestået med én godkendt afvigelse.** Alle punkter er kontrolleret og bestået undtagen branch protection, som GitHub ikke tilbyder for private repoer på gratisplanen. Gruppen godkendte afvigelsen 15.12.2026 (se Afvigelse nedenfor). Brugertesten ([brugertest.md](brugertest.md), T153) er ikke gennemført. |

## Kontrolleret 10.12.2026

| Punkt | Sådan blev det kontrolleret | Resultat |
| --- | --- | --- |
| `.env` kommer ikke i git | `.gitignore` ignorerer `.env` og `.env.*` og undtager kun `.env.example`. Der ligger ingen `.env` i projektmappen. | Bestået. Bekræftes med `git check-ignore .env` nedenfor. |
| Hemmeligheder i `docker-compose.yml` | Alle hemmeligheder hentes fra `.env` som `${VAR:?}`, så Compose stopper, hvis én mangler. Databasen har ingen åben port. | Ingen |
| Hemmeligheder i `.env.example` | Filen har kun pladsholdere: `changeme` og `change-me-at-first-login`. Startkoden skal skiftes ved første login. | Ingen |
| Hemmeligheder i de øvrige filer | Søgning i alle filer, som git ser, efter nøgler fra AWS, GitHub, Slack og OpenAI/Anthropic, private nøgler, JWT'er og databaseadresser med adgangskode. Mapper, der er git-ignoreret, fx `node_modules`, er ikke med. | 0 nøgler. Databaseadresser med adgangskode står kun i `.env.example` (pladsholder) og i CI. Adgangskoder i koden er opdigtede testværdier i `tests/`. |
| CI's testværdier | `ci.yml` skriver en `.env` med `citestpassword123` og `ci-test-password-123`. Stakken findes kun under testen og slettes bagefter med `docker compose down -v`. | Accepteret. Det er ikke rigtige hemmeligheder. |
| 0 kendte åbne fejl | [security-review.md](security-review.md) har 0 åbne fund. Begge fund fra kørslen i [testresultater.md](testresultater.md) er rettet. [tilgaengelighed.md](tilgaengelighed.md) har 0 fund. Der er ingen `TODO`, `FIXME` eller `HACK` i `src`, `tests`, `scripts` og `.github`. Fundet K-1 nedenfor er rettet. | Bestået. Brugertesten kan give nye fund. |
| Afhængigheder | `npm audit --omit=dev` | 0 sårbarheder i de pakker, der kører i drift. 11 moderate i udviklingsværktøjer (R2 i security-review.md). |
| CI-jobbet `test` | Kørt lokalt i samme rækkefølge som i CI: `npm run lint`, `npm run typecheck`, `npm test` og `npm run test:contract` | Bestået. Lint: 0 fejl og 2 advarsler, der fandtes før Phase 11. 380 af 380 test og 3 af 3 kontrakttest. |
| CI-jobbet `e2e` | Kørt mod stakken på Windows (T152) | 88 af 88. CI kører testene på Ubuntu, så den første grønne kørsel på pull requesten er beviset. |
| Acceptkriterier for P1 | [testresultater.md](testresultater.md) | V1–V13 bestået |
| OWASP Top 10 | [security-review.md](security-review.md) | 0 åbne fund |
| Gendannelse fra backup | V13 i [testresultater.md](testresultater.md) | Afprøvet 10.12.2026 |
| Testresultater i `test-results/` | Mappen er git-ignoreret. CI gemmer den ved hver kørsel som artefakterne `test-results` og `e2e-results`. | Bestået efter rettelsen af K-1 |

## Fund under kontrollen

| Fund | Hvad var galt | Rettelse |
| --- | --- | --- |
| K-1 | `npm test` og `npm run test:contract` skrev begge JUnit-filen `test-results/vitest.xml`. I CI kører de lige efter hinanden. Derfor havde artefaktet `test-results` kun kontrakttestens 3 test og ikke alle 380. | Hver delkørsel skriver nu sin egen fil ([package.json](../package.json)): `test:contract` skriver `contract.xml`, `test:unit` skriver `unit.xml`, og `test:integration` skriver `integration.xml`. `vitest.xml` er altid hele kørslen. Prøvet før og efter rettelsen: Før blev `vitest.xml` overskrevet af kontraktkørslen. Efter var den uændret med alle 380 test. |

## Kontrolleret med git og GitHub 15.12.2026

Kontrolleret på `main` (commit `1bc7faf`, svarer til `origin/main`).

| Punkt | Sådan | Resultat |
| --- | --- | --- |
| `.env` er ignoreret | Kommando 1 nedenfor | Bestået. Udskriver `.env`. |
| Hemmeligheder i git-historikken | Kommando 2 og 3 nedenfor, over alle branches | Bestået. Kommando 2 finder 0 træf. Kommando 3 finder kun `changeme` (pladsholder) og `citestpassword123` (CI). Den eneste `.env`-fil, der nogensinde er committet, er `.env.example`. |
| Alle test er grønne i CI | `gh run list --branch main` | Bestået. Den seneste kørsel på `main` (merge af PR #12) er grøn i begge job: "Lint, typecheck og test" og "E2E mod compose-stakken". De fem seneste kørsler på `main` (PR #8–#12) er alle grønne. |
| Branch protection på `main` | `gh api repos/…/branches/main/protection` | **Ikke mulig.** GitHub svarer 403: "Upgrade to GitHub Pro or make this repository public to enable this feature." Det samme gælder rulesets. Se Afvigelse. |

## Afvigelse: branch protection

Repoet er privat og ligger på GitHubs gratisplan. Her kan hverken branch protection eller rulesets slås til. Kravet kan kun opfyldes ved at gøre repoet offentligt eller købe GitHub Pro, og det besluttes af gruppen, ikke i denne kontrol.

I stedet gælder arbejdsgangen fra constitution: alt merges til `main` via pull request, og CI kører på hver pull request og på `main`. Alle merges i historikken (PR #8–#12) er sket på den måde med grøn CI. Forskellen er, at GitHub ikke teknisk forhindrer et push direkte til `main` eller en merge med rødt job. Det afhænger af gruppens disciplin.

Kommandoerne køres i Git Bash i projektmappen:

```bash
# 1. Skal udskrive .env
git check-ignore .env

# 2. Nøgler og private nøgler i hele historikken. Skal ikke udskrive noget.
git log --all -p | grep -nE 'AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{20,}|sk-(ant-)?[A-Za-z0-9_-]{20,}|xox[abprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z ]*PRIVATE KEY'

# 3. Databaseadresser med adgangskode. Må kun udskrive changeme og citestpassword123.
git log --all -p | grep -ioE 'postgres(ql)?://[a-z0-9_]+:[a-z0-9_-]+@' | sort -u
```

## Ved idriftsættelse

| Punkt | Sådan |
| --- | --- |
| `COOKIE_SECURE=true` | Sættes i `.env`, og appen kører bag en HTTPS-reverse proxy. Med `false` sender browseren også session-cookien over HTTP. |
| Den første managers adgangskode | Systemet kræver en ny adgangskode ved første login (V1). Kontrollér, at det er gjort, før klubben tager systemet i brug. |

## Det, der står tilbage

1. Brugertesten (T153) er ikke gennemført, fordi gruppen ikke havde testpersoner før afleveringen. Se [brugertest.md](brugertest.md).
2. Afvigelsen om branch protection er godkendt af gruppen 15.12.2026, og T154 er sat til `[X]` i [tasks.md](../specs/001-resultat-pr-aften/tasks.md).
