# Datamodel: Resultat pr. åbningsdag for Natklubben

**Fase**: 1 (`/speckit-plan`) · **Dato**: 2026-12-07 · **Kilde**: [spec.md](spec.md) (Key Entities,
FR-001–FR-037) · **Teknologi**: PostgreSQL 17 via Drizzle ORM ([research.md](research.md) R-04/R-05)

## Konventioner

- Tabeller og kolonner har engelske navne i `snake_case`. API'et bruger `camelCase`, og
  brugerfladen bruger danske ord.
- Beløb er `bigint` i øre (`*_ore`), datoer er `date`, og tidsstempler er `timestamptz`.
- Alle tabeller har en `id` (identity) som primærnøgle, medmindre andet er angivet. Rækker, der kan
  ændres, har `created_at` og `updated_at`.
- Tekstlængder håndhæves både med Zod (API) og `CHECK` (database).

**Ordliste**

| Dansk | Kode |
| --- | --- |
| åbningsdag | opening_day |
| arrangør | organizer |
| entré, indebar, udebar, garderobe | entrance, main_bar, backyard, wardrobe |
| betalende, gæsteliste, bakkemønt, ledsagere | paying, guest_list, regular_plus_one, companions |
| kasseopgørelse | cash_count |
| dækningsbidrag, fuldt resultat | contribution, full_result |
| fast udgift | fixed_cost |
| historik | audit_log |

## ER-diagram

```mermaid
erDiagram
  users ||--o{ sessions : "har"
  users ||--o{ audit_log : "udfører"
  opening_days ||--o{ events : "har 0..n"
  organizers |o--o{ events : "står for"
  events ||--o{ event_djs : "lineup"
  djs ||--o{ event_djs : "spiller i"
  opening_days ||--o{ revenues : "0..4, én pr. kilde"
  opening_days ||--o| guest_counts : "har"
  opening_days ||--o| cash_counts : "har"
  opening_days ||--o| night_reports : "har"
  opening_days ||--o{ expenses : "har"
  expense_categories ||--o{ expenses : "kategoriserer"
  expense_categories ||--o{ fixed_costs : "kategoriserer"
  djs |o--o{ expenses : "kan være knyttet til"
```

En åbningsdag kan oprettes uden events, men den kan først afsluttes, når den har mindst ét event (se
Tilstande → Komplet). Reglen håndhæves af serveren, og brugerfladen beder om et event, før night
reporten vises.

## Enums

| Enum | Værdier | Bemærkning |
| --- | --- | --- |
| `role` | `manager`, `shift_manager`, `booker` | |
| `opening_day_status` | `planned`, `closed` | |
| `special_condition` | `school_holiday`, `public_holiday`, `private_event`, `other` | skoleferie, helligdag, firmafest, andet |
| `event_type` | `club_night`, `early_event`, `concert`, `other` | |
| `dj_origin` | `local`, `international` | |
| `revenue_source` | `entrance`, `main_bar`, `backyard`, `wardrobe` | Svarer til Entrance, Main bar, Backyard og Wardrobe i dagens night reports |
| `revenue_status` | `registered`, `closed`, `missing` | "Ikke registreret" = ingen række |
| `expense_group` | `artist`, `staff`, `bar`, `other`, `fixed` | `fixed` bruges kun til faste udgifter pr. måned |
| `goal_metric` | `paying_guests`, `contribution`, `full_result` | |
| `audit_action` | `create`, `update`, `delete`, `close` | |

## Tabeller

### users

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| username | text | Gemmes med små bogstaver: API'et laver brugernavnet om til små bogstaver ved oprettelse og login. 3–64 tegn `[a-z0-9._-]` efter omdannelsen. Unikt indeks på `lower(username)`. |
| display_name | text null | ≤ 80 tegn |
| role | role | |
| password_hash | text | Argon2id. Eksponeres aldrig i API'et. |
| is_active | boolean | default `true` |
| must_change_password | boolean | default `true` |
| failed_login_attempts | integer | default 0 |
| locked_until | timestamptz null | Sættes efter 5 fejlforsøg (+15 min.) |
| last_login_at | timestamptz null | |
| created_at, updated_at | timestamptz | |

Brugere slettes aldrig – de deaktiveres (FR-002). Den sidste aktive manager kan ikke deaktiveres
eller miste rollen (`409`).

### sessions

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | text | PK: SHA-256 (hex) af session-tokenet. Selve tokenet findes kun i cookien. |
| user_id | integer | FK → users, ON DELETE CASCADE, indeks |
| expires_at | timestamptz | Fornyes ved brug (12 timers inaktivitet) |
| created_at | timestamptz | |

### opening_days

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| date | date | **UNIK** (FR-004). Den dato, aftenen starter. |
| age_limit | smallint | CHECK 16–30. Forslag ved oprettelse: fredag og lørdag 21, ellers 18. |
| entrance_price_ore | bigint null | CHECK ≥ 0 |
| special_condition | special_condition null | FR-006 |
| special_condition_note | text null | ≤ 200 tegn |
| status | opening_day_status | default `planned` |
| closed_by | integer null | FK → users |
| closed_at | timestamptz null | CHECK: `(status = 'closed') = (closed_at IS NOT NULL)` |
| created_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

Ugedagen gemmes ikke. Den beregnes som ISO-ugedag med `EXTRACT(ISODOW FROM date)` (1 = mandag,
4 = torsdag).

### events

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| opening_day_id | integer | FK → opening_days, ON DELETE CASCADE, indeks |
| name | text | 1–120 tegn |
| type | event_type | default `club_night` |
| genre | text null | ≤ 60 tegn |
| organizer_id | integer null | FK → organizers, ON DELETE RESTRICT, indeks |
| position | smallint | default 0 (rækkefølge, fx early event før klubaften) |
| created_at, updated_at | timestamptz | |

Flere events på samme dato deler åbningsdagens tal (Å-14).

### organizers og djs

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| name | text | 1–120 tegn, unik uden forskel på store og små bogstaver |
| origin (kun djs) | dj_origin null | lokal eller international |
| created_at, updated_at | timestamptz | |

Arrangører og DJs vælges fra listen i stedet for at blive tastet igen, så navne staves ens (US-19).

### event_djs (lineup)

| Kolonne | Type | Regler |
| --- | --- | --- |
| event_id | integer | FK → events, ON DELETE CASCADE. PK (event_id, dj_id). |
| dj_id | integer | FK → djs, ON DELETE RESTRICT, indeks |
| position | smallint | default 0 |

### revenues (indtægter)

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| opening_day_id | integer | FK → opening_days, ON DELETE RESTRICT |
| source | revenue_source | **UNIK (opening_day_id, source)** – én registrering pr. kilde (FR-007) |
| status | revenue_status | |
| amount_ore | bigint null | |
| missing_reason | text null | ≤ 200 tegn |
| updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

CHECK (FR-016, FR-035):

```text
(status = 'registered' AND amount_ore >= 0 AND missing_reason IS NULL)
OR (status = 'closed'  AND amount_ore = 0   AND missing_reason IS NULL)
OR (status = 'missing' AND amount_ore IS NULL AND missing_reason IS NOT NULL)
```

### guest_counts (gæstetal)

| Kolonne | Type | Regler |
| --- | --- | --- |
| opening_day_id | integer | PK og FK → opening_days, ON DELETE RESTRICT |
| paying | integer null | CHECK ≥ 0 |
| guest_list | integer null | CHECK ≥ 0 |
| regular_plus_one | integer null | CHECK ≥ 0 (bakkemønt) |
| companions | integer null | CHECK ≥ 0 |
| updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

`null` betyder "mangler". Der gemmes ingen oplysninger om enkelte gæster (FR-017).

### cash_counts (kasseopgørelse for indebaren)

| Kolonne | Type | Regler |
| --- | --- | --- |
| opening_day_id | integer | PK og FK → opening_days, ON DELETE RESTRICT |
| difference_ore | bigint null | Må være negativ (FR-036) |
| float_start_ore | bigint null | CHECK ≥ 0 (byttepenge ved start) |
| cash_total_ore | bigint null | CHECK ≥ 0 (kontant i alt) |
| updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

Kasseopgørelsen indgår aldrig i omsætning eller resultat. Én af dagens night reports lagde
fejlagtigt kontant i alt oven i totalen.

### night_reports

| Kolonne | Type | Regler |
| --- | --- | --- |
| opening_day_id | integer | PK og FK → opening_days, ON DELETE RESTRICT |
| mood_score | smallint null | CHECK 1–5 (antagelse Å-15) |
| mood_comment | text null | ≤ 500 tegn |
| narrative | text null | ≤ 5000 tegn (aftenens forløb) |
| problems | text null | ≤ 5000 tegn |
| damages | text null | ≤ 5000 tegn |
| follow_up_notes | text null | ≤ 5000 tegn (fx reparationer og mangler) |
| updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

Event, arrangør og lineup ligger på `events` og er forudfyldt, hvis bookeren har oprettet aftenen
(FR-009). Brugerfladen viser ved fritekstfelterne, at navne og andre personoplysninger ikke må
skrives (antagelse Å-13).

### expense_categories (udgiftskategorier)

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| name | text | 1–60 tegn, unik uden forskel på store og små bogstaver |
| group | expense_group | |
| is_hidden | boolean | default `false`. Skjult = kan ikke vælges til nye udgifter (FR-014). |
| is_system | boolean | default `false`. Seedede kategorier kan omdøbes og skjules, men ikke slettes. |
| created_at, updated_at | timestamptz | |

En kategori kan kun slettes, hvis den ikke er brugt. Fremmednøglerne fra `expenses` og `fixed_costs`
har `RESTRICT`, og API'et svarer `409` "Kategorien er brugt og kan kun skjules".

**Seed:** DJ-honorar, Fly og Hotel (`artist`), Personale (`staff`), Øvrige (`other`), Husleje
(`fixed`).

### expenses (udgifter)

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| opening_day_id | integer | FK → opening_days, ON DELETE RESTRICT, indeks |
| category_id | integer | FK → expense_categories, ON DELETE RESTRICT, indeks. Gruppen må ikke være `fixed`. |
| amount_ore | bigint | CHECK ≥ 0 |
| description | text null | ≤ 200 tegn |
| dj_id | integer null | FK → djs (fx honorar til en bestemt DJ) |
| allocation_group_id | uuid null | Samme værdi for en udgift fordelt på flere aftener (antagelse Å-08) |
| created_by, updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

Regler i service-laget:

- Bookeren må kun bruge kategorier i gruppen `artist`.
- Skjulte kategorier kan ikke vælges til nye udgifter.
- En udgift på flere datoer (1–7) gemmes som én række pr. aften, fordelt efter reglen i
  [Beregnede værdier](#beregnede-værdier).

### fixed_costs (faste udgifter pr. måned)

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| month | date | Første dag i måneden (CHECK `EXTRACT(DAY FROM month) = 1`) |
| category_id | integer | FK → expense_categories (gruppen `fixed`). **UNIK (month, category_id)** |
| amount_ore | bigint | CHECK ≥ 0 |
| note | text null | ≤ 200 tegn |
| updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

### goals (mål – Could)

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | integer identity | PK |
| weekday | smallint | CHECK 1–7 (ISO) |
| metric | goal_metric | **UNIK (weekday, metric)** |
| target | bigint | CHECK ≥ 0. Antal gæster eller øre. |
| updated_by | integer | FK → users |
| created_at, updated_at | timestamptz | |

### audit_log (historik)

| Kolonne | Type | Regler |
| --- | --- | --- |
| id | bigint identity | PK |
| occurred_at | timestamptz | default `now()` |
| user_id | integer null | FK → users. `null` = systemet (fx første manager ved opstart). |
| action | audit_action | |
| entity_type | text | fx `revenue`, `expense`, `opening_day`, `fixed_cost` |
| entity_id | text | |
| opening_day_date | date null | Til aftenens historik. Ingen FK, fordi planlagte åbningsdage kan slettes. |
| affects_month | date null | Sættes ved ændringer i `fixed_cost` og `opening_day`, fordi de påvirker andelen af faste udgifter |
| field | text null | Ved `update` |
| old_value | jsonb null | |
| new_value | jsonb null | |

- Trigger `audit_log_append_only`: `BEFORE UPDATE OR DELETE` → `RAISE EXCEPTION` (FR-030).
- Indeks på (opening_day_date, occurred_at) og (affects_month).
- Adgangskoder, hashes og session-tokens skrives aldrig i historikken.

## Tilstande

**Åbningsdag**

```text
planned ──POST /close (kræver komplet registrering)──▶ closed
   │
   └── DELETE (kun uden registreringer; manager eller booker)
```

- En afsluttet aften kan ikke genåbnes. Manageren kan stadig rette tal, og rettelserne står i
  historikken (antagelse Å-04).
- **Komplet** (aftenen kan afsluttes, FR-010):
  1. Alle fire indtægtskilder har en række (`registered`, `closed` eller `missing` med begrundelse).
  2. Alle fire gæstekategorier er udfyldt.
  3. Alle tre felter i kasseopgørelsen er udfyldt.
  4. Night reporten har stemning (1–5) og aftenens forløb.
  5. Åbningsdagen har mindst ét event.
- En indtægt med status `missing` og begrundelse blokerer ikke afslutningen, men gør resultatet
  foreløbigt.
- Udgifter kræves ikke for at afslutte, fordi de kan komme senere (antagelse Å-03).

**Bruger:** aktiv ↔ deaktiveret. Deaktivering sletter brugerens sessioner.

**Udgiftskategori:** synlig ↔ skjult. Kan kun slettes, hvis den ikke er brugt.

## Adgang til data

| Rolle | Data |
| --- | --- |
| manager | Alt |
| shift_manager | Åbningsdage med status `planned` og dato ≤ driftsdato: events, indtægter, gæstetal, kasseopgørelse, night report og "hvad mangler" |
| booker | Alle åbningsdage: events, indtægter, gæstetal og night reports. Udgifter kun i gruppen `artist`. Aldrig resultat, faste udgifter, kasseopgørelse eller historik (antagelse Å-12). |

Den fulde matrix pr. operation står i [contracts/README.md](contracts/README.md).

## Beregnede værdier

Alle beløb er i øre. Afrunding sker halvt op til nærmeste øre, og gennemsnit af gæstetal vises med
én decimal. **Summer** bruger de tilgængelige værdier og markeres som foreløbige, hvis noget
mangler. **Forholdstal** beregnes kun, når alle indgående tal findes og nævneren ikke er 0.

| Værdi | Formel | Mangler, når |
| --- | --- | --- |
| Omsætning i alt | Σ indtægter (`registered` + `closed` = 0) | Ingen indtægtsrækker |
| Omsætning entré + bar | entrance + main_bar + backyard | En af de tre mangler |
| Barsalg | main_bar + backyard | En af de to mangler |
| Aftenens udgifter | Σ expenses på datoen | – (0, hvis ingen) |
| Dækningsbidrag | omsætning − aftenens udgifter | Omsætning mangler |
| Andel af faste udgifter | Månedens Σ fixed_costs = T fordelt på månedens N åbningsdage sorteret efter dato: `floor(T/N)`, og de første `T mod N` dage får 1 øre ekstra | Ingen faste udgifter for måneden |
| Fuldt resultat | dækningsbidrag − andel af faste udgifter | Dækningsbidrag eller andel mangler |
| Tab | fuldt resultat < 0 (eller dækningsbidrag < 0, hvis fuldt resultat mangler) | – |
| Gæster i alt | paying + guest_list + regular_plus_one + companions | En kategori mangler |
| Barsalg pr. betalende gæst / pr. gæst | barsalg / paying, barsalg / gæster i alt | Barsalg eller gæstetal mangler, eller gæstetallet er 0 |
| Personaleudgift | Σ udgifter i gruppen `staff` | – |
| Personaleandel | personaleudgift / omsætning | Omsætning mangler eller er 0 |
| Barens resultat | barsalg − Σ udgifter i gruppen `bar` | Ingen udgifter i gruppen `bar` (FR-034) |

**Fordeling af en udgift over flere aftener:** samme regel som andelen af faste udgifter. Eksempel:
hotel 1.500,01 kr. på to aftener = 750,01 kr. + 750,00 kr.

**Foreløbigt resultat:** Mindst én indtægtskilde mangler (ikke registreret eller `missing`), eller
der er ingen personaleudgift på aftenen. Begge vises i listen over manglende tal.

**Periodens totaler** (dashboard og månedsudtræk): Omsætning, aftenens udgifter og andel af faste
udgifter summeres over alle åbningsdage i perioden med de tilgængelige værdier. Dækningsbidrag i alt
= omsætning i alt − aftenens udgifter i alt, og fuldt resultat i alt = dækningsbidrag i alt − andel
i alt. Udgifter på en dag uden indtægter tæller derfor med, selv om dagens eget dækningsbidrag
mangler. For en hel måned er andelen i alt præcis månedens faste udgifter, så det fulde resultat i
alt svarer til månedens indtægter minus alle udgifter. Totalerne er foreløbige, hvis én dag mangler
tal, og fuldt resultat i alt mangler, hvis en dag mangler faste udgifter.

## Validering (sammenfatning)

| Regel | Krav | Svar ved fejl |
| --- | --- | --- |
| Beløb er heltal ≥ 0 i øre (undtagen `difference_ore`) | FR-015 | 422 |
| Brugerfladen afviser tekst og mere end to decimaler, før beløbet sendes (fx "1.234,567") | FR-015 | Feltfejl i UI |
| Gæstetal er heltal ≥ 0 | FR-015 | 422 |
| `missing` kræver begrundelse, og `closed` har intet beløb | FR-035 | 422 |
| Én åbningsdag pr. dato | FR-004 | 409 |
| Én registrering pr. indtægtskilde (PUT er idempotent) | FR-007 | – |
| Brugt kategori kan ikke slettes | FR-014 | 409 |
| Én fast udgift pr. kategori pr. måned | FR-037 | 409 |
| Ændring af en afsluttet aften (ikke-manager) | Å-04 | 403 |
| Datoer i `YYYY-MM-DD`, måneder i `YYYY-MM` | – | 422 |

## Datamængde

Ca. 156 åbningsdage om året, 4 indtægter og 3–6 udgifter pr. aften samt ca. 50 historikposter pr.
aften giver omkring 10.000 historikposter om året. Indeksene ovenfor er rigeligt til SC-003 (under
2 sekunder). Personoplysninger er begrænset til brugernavne og visningsnavne for medarbejdere.
