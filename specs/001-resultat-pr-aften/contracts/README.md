# Kontrakter: Resultat pr. åbningsdag

**Fase**: 1 (`/speckit-plan`) · **Dato**: 2026-12-07

| Fil | Indhold |
| --- | --- |
| [openapi.yaml](openapi.yaml) | REST API'et (OpenAPI 3.1): 54 operationer under `/api/v1` med skemaer, statuskoder, `x-roles`, `x-scope` og `x-requirements` (sporbarhed til US/FR/NF) |

## Sådan bruges kontrakten

- **Kilde til implementeringen:** Hono-ruterne (`createRoute()`) skal have samme metode, sti,
  succes-statuskode og skemaer som her. Kontrakttesten sammenligner det genererede dokument
  (`/api/v1/openapi.json`) med denne fil (research R-15).
- **Ændringer:** Ændres API'et, opdateres `openapi.yaml` og koden i samme pull request
  (constitution, Arbejdsgang). Breaking changes kræver en ny version (`/api/v2`).
- **Swagger UI:** Når appen kører, ligger dokumentationen på `/api/v1/docs` (kræver login).
- **Klienter:** Brugerfladen er den eneste klient i v1. Den bruger typer, der er genereret fra
  dokumentet med `openapi-typescript`.

## Rolle- og adgangsmatrix

Matrixen er grundlaget for adgangsmatrix-testen (SC-007). Roller uden adgang får `403`, og kald
uden login får `401` (undtagen login).

**Tegn:** ✓ = adgang · **S** = kun shift manager-scope (status `planned` og dato ≤ driftsdato) ·
**P** = kun planlagte dage · **A** = kun udgiftsgruppen `artist` · – = `403`

| Operation | Manager | Shift manager | Booker | Krav |
| --- | :-: | :-: | :-: | --- |
| `POST /auth/login` | offentlig | offentlig | offentlig | US-05, NF-01 |
| `POST /auth/logout` | ✓ | ✓ | ✓ | US-05 |
| `GET /auth/me` | ✓ | ✓ | ✓ | US-05 |
| `POST /auth/password` | ✓ | ✓ | ✓ | US-05 |
| `GET /users` | ✓ | – | – | US-05 |
| `POST /users` | ✓ | – | – | US-05 |
| `PATCH /users/{userId}` | ✓ | – | – | US-05 |
| `GET /opening-days` | ✓ | S | ✓ | US-21 |
| `POST /opening-days` | ✓ | dato ≤ driftsdato¹ | ✓ | US-19 |
| `GET /opening-days/{date}` | ✓ | S | ✓ | US-22 |
| `PATCH /opening-days/{date}` | ✓ | S² | P³ | US-25, FR-004/006 |
| `DELETE /opening-days/{date}` | ✓⁴ | – | P⁴ | US-19 |
| `POST /opening-days/{date}/events` | ✓ | S | P | US-19, US-16 |
| `PATCH /events/{eventId}` | ✓ | S | P | US-16, US-20 |
| `DELETE /events/{eventId}` | ✓ | S | P | US-16 |
| `GET /organizers` | ✓ | ✓ | ✓ | US-19 |
| `POST /organizers` | ✓ | ✓ | ✓ | US-19 |
| `PATCH /organizers/{organizerId}` | ✓ | – | ✓ | US-19 |
| `GET /organizers/{organizerId}/stats` | ✓ | – | ✓ | US-23 |
| `GET /djs` | ✓ | ✓ | ✓ | US-19 |
| `POST /djs` | ✓ | ✓ | ✓ | US-19 |
| `PATCH /djs/{djId}` | ✓ | – | ✓ | US-19 |
| `GET /djs/{djId}/stats` | ✓ | – | ✓ | US-23 |
| `GET /opening-days/{date}/revenues` | ✓ | S | ✓ | US-14, US-22 |
| `PUT /opening-days/{date}/revenues/{source}` | ✓ | S | – | US-14, US-18 |
| `GET /opening-days/{date}/guest-counts` | ✓ | S | ✓ | US-15, US-22 |
| `PUT /opening-days/{date}/guest-counts` | ✓ | S | – | US-15, US-18 |
| `GET /opening-days/{date}/cash-count` | ✓ | S | – | FR-036 |
| `PUT /opening-days/{date}/cash-count` | ✓ | S | – | FR-036 |
| `GET /opening-days/{date}/night-report` | ✓ | S | ✓ | US-16, US-22 |
| `PUT /opening-days/{date}/night-report` | ✓ | S | – | US-16, US-18 |
| `GET /opening-days/{date}/completeness` | ✓ | S | – | US-17 |
| `POST /opening-days/{date}/close` | ✓ | S | – | US-17 |
| `GET /opening-days/{date}/expenses` | ✓ | – | A | US-07, US-20 |
| `POST /expenses` | ✓ | – | A | US-07, US-20 |
| `PATCH /expenses/{expenseId}` | ✓ | – | A | US-07, US-20 |
| `DELETE /expenses/{expenseId}` | ✓ | – | A | US-20 |
| `GET /expense-categories` | ✓ | – | A | US-08 |
| `POST /expense-categories` | ✓ | – | – | US-08 |
| `PATCH /expense-categories/{categoryId}` | ✓ | – | – | US-08 |
| `DELETE /expense-categories/{categoryId}` | ✓ | – | – | US-08 |
| `GET /fixed-costs` | ✓ | – | – | FR-037 |
| `POST /fixed-costs` | ✓ | – | – | FR-037 |
| `PATCH /fixed-costs/{fixedCostId}` | ✓ | – | – | FR-037 |
| `DELETE /fixed-costs/{fixedCostId}` | ✓ | – | – | FR-037 |
| `GET /opening-days/{date}/result` | ✓ | – | – | US-01, US-02, US-11, US-13 |
| `GET /reports/period` | ✓ | – | – | US-03, US-11, US-09 |
| `GET /reports/compare` | ✓ | – | ✓ | US-24 |
| `GET /reports/before-after` | ✓ | – | – | US-04 |
| `GET /reports/staffing` | ✓ | – | – | US-12 |
| `GET /reports/monthly-export` | ✓ | – | – | US-10 |
| `GET /goals` | ✓ | – | – | US-09 |
| `PUT /goals` | ✓ | – | – | US-09 |
| `GET /opening-days/{date}/history` | ✓ | – | – | US-06 |

1. Antagelse fra clarify Q2 (ikke besvaret): Shift manageren kan oprette aftenen, hvis bookeren
   ikke har gjort det.
2. Shift manager må kun ændre aldersgrænse og entrépris.
3. Booker må ændre alle felter, mens dagen er planlagt, og derefter kun særlige forhold.
4. Kun planlagte dage uden registreringer. Ellers `409`.

**Afsluttede aftener:** Kun manager kan ændre tal (antagelse Å-04). Alle andre ændringer på en
afsluttet aften giver `403`.

`/api/v1/openapi.json` og `/api/v1/docs` kræver login (alle roller) og er ikke operationer i
kontrakten.

## Statuskoder

| Kode | Betydning |
| --- | --- |
| 200 / 201 / 204 | OK, oprettet, uden indhold |
| 401 | Ikke logget ind, eller sessionen er udløbet |
| 403 | Logget ind, men rollen eller data uden for rollens scope giver ikke adgang |
| 404 | Findes ikke |
| 409 | Konflikt: dato eller navn findes allerede, kategorien er brugt, aftenen mangler tal eller er allerede afsluttet |
| 422 | Ugyldige værdier (feltliste i `errors`) |
| 429 | For mange fejlede login (`Retry-After`) |
| 503 | Databasen svarer ikke |
