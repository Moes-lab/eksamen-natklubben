# Brugertest (T153)

| | |
| --- | --- |
| Opgave | T153 – brugertest med én testperson pr. rolle |
| Krav | **SC-002:** En shift manager registrerer en hel aften (indtægter, gæstetal og night report) på højst 10 minutter, målt med stopur (NF-04). **SC-004:** En ny bruger løser sin rolles hovedopgave uden hjælp efter højst 10 minutters introduktion. Det skal gælde for 3 af 3 testpersoner (NF-06). |
| Status | **Ikke gennemført før afleveringen.** Gruppen havde ingen testpersoner til rådighed. SC-002 (en hel aften på højst 10 minutter) og SC-004 (hovedopgaven uden hjælp) er derfor ikke målt med brugere. Forløbene er kun vist at virke med E2E-testene nedenfor. Dokumentet er protokollen, så testen kan gennemføres senere. Felterne markeret _udfyldes_ skrives ind under og efter testen. |
| Dato | _udfyldes_ |
| Testleder | _udfyldes (rolle, fx "studerende i gruppen")_ |

Testpersoner omtales kun ved deres rolle, aldrig ved navn.

## Forberedelse

1. Start en teststak som i [quickstart.md](../specs/001-resultat-pr-aften/quickstart.md) afsnit 2–3. Lav afsnit 4 og 5 (brugere og testdata), men ikke V2–V11. Så er aftenen 2026-01-30 tom og klar til registrering.
2. Giv hver testperson et login med sin rolle. Testpersonen skifter selv startkoden ved første login. Det er en del af testen.
3. Print night report 1 som papir, sådan som shift manageren har den efter lukning. Tallene står i quickstart V2: entré 26.050,00, indebar 44.507,00, udebar 7.225,00, garderoben mangler, fordi kassen ikke kunne printe, kasseopgørelse 165,00 · 580,00 · 800,00, gæster 600 · 40 · 25 · 10, stemning 4 og et kort forløb.
4. Shift manageren bruger en telefon. Booker og manager bruger en bærbar. Hav et stopur klar.
5. Find helst én testperson, der bruger skærmlæser eller zoom til hverdag (se T-6 i [tilgaengelighed.md](tilgaengelighed.md)).
6. Kør ikke E2E-testene eller `npm run perf` mod teststakken. De opretter deres egne data og skifter den første managers adgangskode.

## Gennemførelse

- **Introduktion (højst 10 minutter pr. person):** Vis login, menuen og én skærm for rollen. Vis ikke selve testopgaven. Notér introduktionens længde.
- **Under opgaven:** Testlederen hjælper ikke. Bed testpersonen tænke højt. Spørger testpersonen om hjælp, noteres det, og opgaven tæller som "med hjælp".
- **Stopur (SC-002):** Starter, når shift manageren åbner Registrering for 2026-01-30. Stopper, når "Afslut aften" er bekræftet.
- **Rækkefølge:** Shift manager, booker og til sidst manager, fordi managerens opgaver bruger den afsluttede aften.

## Opgaver

| Rolle | Hovedopgave | Bestået når |
| --- | --- | --- |
| Shift manager | Registrér aftenen 2026-01-30 fra papir-night-reporten: indtægter, at garderoben mangler (med begrundelse), kasseopgørelse, gæstetal og night report. Afslut derefter aftenen. | Aftenen er afsluttet med de rigtige tal. Omsætningen er 77.782,00 kr. og markeret som foreløbig. Tiden er højst 10:00, og der er ikke givet hjælp. |
| Booker | Opret en kommende fredag efter testdagen med Klubaften, arrangøren Crew A og DJ Alfa. Registrér DJ-honorar 8.000,00 kr. til DJ Alfa på aftenen. Find derefter alle aftener med Crew A. | Aftenen findes med arrangør og lineup, udgiften står på aftenen, og søgningen viser alle Crew A's aftener. Ingen hjælp. |
| Manager | Find resultatet for 2026-01-30, og sig, om aftenen gav overskud eller tab, og om tallet er endeligt. Registrér garderoben på den afsluttede aften (fx 5.000,00 kr.), og find rettelsen i historikken. Find omsætningen for januar 2026 på dashboardet. | Testpersonen siger, at aftenen gav overskud, men at tallet er foreløbigt. Rettelsen står i historikken med gammel og ny værdi, og januars omsætning er fundet. Ingen hjælp. |

Alle tre opgaver kan løses i appen. E2E-testene kører de samme forløb på desktop og mobil, og de skal være grønne på den version, der testes:

| Rolle | Forløb | E2E-test |
| --- | --- | --- |
| Shift manager | Registrering på telefon, garderobe der mangler, med begrundelse, og afslutning af aftenen | `us2-registrering.spec.ts` og `us6-afslutning.spec.ts` (V2) |
| Booker | Kommende aften med arrangør og DJ, DJ-honorar til en DJ og søgning på arrangør | `us7-planlaegning.spec.ts` (V10), `us3-udgifter.spec.ts` og `us5-soegning.spec.ts` (V7) |
| Manager | Resultat for en aften, rettelse af en afsluttet aften med historik og dashboardet | `us4-resultat.spec.ts` (V5 og V6) og `us6-afslutning.spec.ts` (V8) |

E2E-testene viser kun, at forløbene virker. Om de er lette at bruge, er det, brugertesten skal vise.

## Resultater

| Rolle | Enhed | Introduktion (min) | Tid på opgaven (mm:ss) | Uden hjælp | Bestået |
| --- | --- | ---: | ---: | --- | --- |
| Shift manager | Telefon | _udfyldes_ | _udfyldes_ | _ja/nej_ | _ja/nej_ |
| Booker | Bærbar | _udfyldes_ | _udfyldes_ | _ja/nej_ | _ja/nej_ |
| Manager | Bærbar | _udfyldes_ | _udfyldes_ | _ja/nej_ | _ja/nej_ |

- **SC-002:** _udfyldes (bestået, hvis shift managerens tid er højst 10:00)_
- **SC-004:** _udfyldes (bestået ved 3 af 3 uden hjælp)_

## Observationer

| Nr. | Rolle | Hvad skete der | Alvor (høj, middel, lav) | Rettelse eller beslutning |
| --- | --- | --- | --- | --- |
| B-1 | _udfyldes_ | _udfyldes_ | _udfyldes_ | _udfyldes_ |

Problemer med alvor "høj" rettes og testes igen, før løsningen tages i brug (SC-010: 0 åbne fejl).

## Konklusion

_udfyldes_
