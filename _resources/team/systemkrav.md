# Systemkrav – Natklubben

**Version:** 0.2 (udkast), 7.12.2026  
**Bruges til:** input til GitHub Spec Kit (`/speckit.specify`) og kravafsnittet i rapporten (kap. 6.3)  
**Grundlag:** SIPOC-analysen, interviewet med bookeren (25.11.2026) og casebeskrivelsen  
**Ændret i 0.2:** Ejer og manager er slået sammen til én rolle (manager). Den tidligere US-12 (personaleudgift) indgår nu i US-07, og user stories efter US-11 er rykket ét nummer ned.

> Klubben er anonym og kaldes Natklubben. Personer omtales kun med deres rolle.
> Dokumentet beskriver, hvad systemet skal kunne og hvorfor – ikke hvordan det bygges. Teknologi og arkitektur besluttes senere i `/speckit.plan`.
> Uafklarede punkter har et Å-nummer og står i afsnit 7.

---

## 1. Formål

Natklubben kan ikke se, hvilke åbningsdage der giver overskud, og hvor tabene opstår, fordi aftenens tal ligger spredt: lineup og stemning står i en night report på mail, salgstal i Excel og udgifterne først i månedsregnskabet. Systemet skal samle aftenens indtægter, udgifter, gæstetal og night report ét sted og vise overskud eller tab pr. åbningsdag, så ledelsen ikke skal vente på månedsregnskabet. Samtidig skal bookeren og manageren kunne søge i og sammenligne tidligere aftener og vurdere dem ud fra samlede tal frem for mavefornemmelse.

---

## 2. Brugere og roller

| Rolle | Formål med rollen | Skal kunne se | Skal kunne gøre |
|---|---|---|---|
| **Manager** | Følger barsalget, planlægger bemandingen og vil se overskud eller tab pr. åbningsdag i stedet for at vente på månedsregnskabet. | Alt for alle aftener: indtægter, udgifter, gæstetal, night reports, resultat og historik over rettelser. | Oprette brugere og give dem roller · registrere og rette udgifter (fx personale) · sammenligne aftener og måle effekten af ændringer · planlægge bemanding ud fra tidligere aftener · sætte mål · trække en måneds tal ud. |
| **Shift manager** | Tæller op ved lukning, samler aftenholdets noter og registrerer aftenens tal og night report. | Den aften, der registreres, og hvad der mangler at blive udfyldt. | Registrere indtægter, gæstetal og night report · afslutte aftenen · rette fejl, før aftenen er afsluttet. |
| **Booker** | Planlægger programmet og vurderer DJs og arrangører (event crews) ud fra tidligere aftener. | Night reports, gæstetal og indtægter for alle aftener samt artistudgifter. | Oprette kommende aftener · registrere artistudgifter · søge i og sammenligne aftener · markere aftener med særlige forhold. |

Adgangen følger princippet om, at hver rolle kun ser det, den har brug for. Fordelingen er gruppens forslag. Især om bookeren må se udgifter og resultat, skal afklares med Natklubben (Å-12).

---

## 3. Funktionelle krav (user stories)

### Pains, som user stories henviser til

| Nr. | Pain | Kort fortalt |
|---|---|---|
| 1 | Datagab | Lineup og stemning står i night reporten, salgstal i Excel og udgifter i månedsregnskabet. Ingen kan aflæse resultatet pr. aften ved lukning. |
| 2 | Uklar registrering | Det er uafklaret, hvem der registrerer hvilke tal, og om gæsteliste, bakkemønt og ledsagere tælles med i gæstetallet. Tallene kan ikke sammenlignes mellem aftener. |
| 3 | Søgning | Night reports ligger i en mappe og skal findes på dato eller arrangør. |
| 4 | Ventetid | Resultatet kan først ses, når månedsregnskabet er færdigt. |
| 5 | Mavefornemmelse | Bookeren og manageren vurderer aftener ud fra erfaring frem for samlede tal. |

### Oversigt

Prioritet efter MoSCoW: Must, Should eller Could. Det, systemet ikke skal kunne (Won't), står i afsnit 6.

| ID | Rolle | User story (kort) | Prioritet | Pain |
|---|---|---|---|---|
| US-01 | Manager | Se overskud eller tab for hver åbningsdag | Must | 1, 4 |
| US-02 | Manager | Se resultatet fordelt på entré, indebar, udebar, garderobe og udgiftskategorier | Must | 1, 5 |
| US-03 | Manager | Se alle åbningsdage i en periode med resultat pr. dag | Must | 1, 4 |
| US-04 | Manager | Sammenligne aftener før og efter en ændring (fx ny entrépris om torsdagen) | Should | 5 |
| US-05 | Manager | Oprette brugere og give dem en rolle | Must | 2 |
| US-06 | Manager | Se, hvem der har registreret og rettet tal, og hvornår | Should | 2 |
| US-07 | Manager | Registrere og rette aftenens udgifter (fx personale) | Must | 1, 4 |
| US-08 | Manager | Tilføje nye udgiftskategorier | Could | 2 |
| US-09 | Manager | Sætte mål for gæstetal og resultat pr. ugedag | Could | 5 |
| US-10 | Manager | Trække en måneds tal ud til månedsregnskabet | Could | 4 |
| US-11 | Manager | Se barsalg (indebar og udebar) pr. aften og pr. gæst | Must | 1, 5 |
| US-12 | Manager | Se tidligere sammenlignelige aftener som grundlag for bemanding | Should | 5 |
| US-13 | Manager | Se barens resultat pr. aften | Could | 1, 5 |
| US-14 | Shift manager | Registrere entré, indebar, udebar og garderobe ved lukning | Must | 1, 4 |
| US-15 | Shift manager | Registrere gæstetal: betalende, gæsteliste, bakkemønt og ledsagere | Must | 2 |
| US-16 | Shift manager | Udfylde en struktureret night report koblet til aftenens tal | Must | 1, 3 |
| US-17 | Shift manager | Se, hvad der mangler, og afslutte aftenen | Should | 2, 4 |
| US-18 | Shift manager | Rette fejl i aftenens tal | Should | 2 |
| US-19 | Booker | Oprette kommende aftener (dato, event, arrangør, lineup, entrépris) | Should | 2, 3 |
| US-20 | Booker | Registrere artistudgifter (DJ-honorar, fly, hotel) | Must | 1, 4 |
| US-21 | Booker | Søge i aftener og night reports (dato, arrangør, DJ, event) | Must | 3 |
| US-22 | Booker | Se aftenens tal og night report samlet | Must | 1, 5 |
| US-23 | Booker | Se nøgletal for en arrangør eller DJ på tværs af aftener | Must | 5 |
| US-24 | Booker | Sammenligne aftener på samme ugedag og pr. arrangør | Must | 5 |
| US-25 | Booker | Markere aftener med særlige forhold (ferie, helligdag, firmafest) | Should | 5 |

### 3.1 Manager

#### US-01 · Se overskud eller tab for hver åbningsdag

> Som manager vil jeg kunne se overskud eller tab for hver åbningsdag, så jeg ikke skal vente på månedsregnskabet for at vide, om en aften gav overskud.

**Prioritet:** Must · **Pain:** 1, 4 · **Afhænger af:** Å-03, Å-07

Acceptkriterier:
1. **Givet** at en aftens indtægter og udgifter er registreret, **når** jeg åbner aftenen, **så** ser jeg samlede indtægter, samlede udgifter og resultatet (indtægter minus udgifter).
2. **Givet** at der mangler tal for aftenen, **når** jeg åbner den, **så** er resultatet markeret som foreløbigt, og der står, hvilke tal der mangler.
3. **Givet** at et tal er blevet rettet, **når** jeg åbner aftenen igen, **så** er resultatet beregnet ud fra de nyeste tal.

#### US-02 · Se hvor tabet opstår

> Som manager vil jeg kunne se en aftens resultat fordelt på entré, indebar, udebar, garderobe og de enkelte udgiftskategorier, så jeg kan se, hvor tabet opstår.

**Prioritet:** Must · **Pain:** 1, 5 · **Afhænger af:** Å-07

Acceptkriterier:
1. **Givet** en registreret aften, **når** jeg åbner resultatet, **så** ser jeg beløbet for hver indtægtskilde og hver udgiftskategori for sig.
2. **Givet** en registreret aften, **når** posterne lægges sammen, **så** giver de præcis det viste resultat.

#### US-03 · Se alle åbningsdage i en periode

> Som manager vil jeg kunne se alle åbningsdage i en valgt periode (fx en måned) med resultatet for hver dag, så jeg kan se, hvilke åbningsdage der giver overskud, og hvilke der giver tab.

**Prioritet:** Must · **Pain:** 1, 4

Acceptkriterier:
1. **Givet** at jeg vælger en periode, **når** oversigten vises, **så** står alle åbningsdage i perioden med dato, ugedag, event og resultat.
2. **Givet** en åbningsdag med underskud, **når** den vises i oversigten, **så** er den tydeligt markeret som tab.
3. **Givet** en valgt periode, **når** oversigten vises, **så** ser jeg også periodens samlede indtægter, udgifter og resultat.

#### US-04 · Måle effekten af en ændring

> Som manager vil jeg kunne sammenligne sammenlignelige aftener før og efter en ændring (fx en ny entrépris om torsdagen) på gæstetal og samlet omsætning fra entré og bar, så vi kan måle, om ændringen virker.

**Prioritet:** Should · **Pain:** 5 · **Afhænger af:** Å-11

Acceptkriterier:
1. **Givet** at jeg vælger en ugedag og to perioder (før og efter ændringen), **når** jeg sammenligner, **så** ser jeg for hver periode antal aftener, gennemsnitligt gæstetal og gennemsnitlig omsætning fra entré og bar.
2. **Givet** at entréprisen er registreret på aftenerne, **når** jeg sammenligner, **så** kan jeg se, hvilken entrépris der gjaldt i hver periode.
3. **Givet** at nogle aftener er markeret med særlige forhold (US-25), **når** jeg sammenligner, **så** kan jeg udelade dem.

#### US-05 · Oprette brugere og give dem en rolle

> Som manager vil jeg kunne oprette brugere og give dem en rolle, så hver medarbejder kun ser og gør det, rollen skal.

**Prioritet:** Must · **Pain:** 2 · **Afhænger af:** Å-12

Acceptkriterier:
1. **Givet** at jeg har oprettet en bruger med en rolle, **når** brugeren logger ind, **så** har brugeren kun adgang til det, rollen må se og gøre (afsnit 2).
2. **Givet** en person, der ikke er logget ind, **når** personen prøver at åbne systemet, **så** bliver personen bedt om at logge ind og ser ingen tal.
3. **Givet** at en medarbejder stopper, **når** jeg deaktiverer brugeren, **så** kan brugeren ikke længere logge ind, men det, brugeren har registreret, bliver bevaret.

#### US-06 · Se historik over registreringer og rettelser

> Som manager vil jeg kunne se, hvem der har registreret og rettet en aftens tal og hvornår, så det er tydeligt, hvem der står for hvilke tal.

**Prioritet:** Should · **Pain:** 2

Acceptkriterier:
1. **Givet** en registreret aften, **når** jeg åbner historikken, **så** ser jeg, hvem der registrerede hvert tal, og hvornår.
2. **Givet** at et tal er rettet, **når** jeg åbner historikken, **så** ser jeg den gamle og den nye værdi, hvem der rettede, og hvornår.

#### US-07 · Registrere og rette aftenens udgifter

> Som manager vil jeg kunne registrere og rette aftenens udgifter i faste kategorier (fx personale), også når en udgift først kendes senere, så resultatet bliver komplet.

**Prioritet:** Must · **Pain:** 1, 4 · **Afhænger af:** Å-01, Å-07, Å-08

Acceptkriterier:
1. **Givet** en åbningsdag, **når** jeg registrerer en udgift i en kategori, fx personaleudgiften, **så** indgår beløbet i aftenens udgifter og resultat.
2. **Givet** en aften, der allerede er afviklet, **når** jeg registrerer en udgift, der først er kendt senere, **så** bliver aftenens resultat opdateret.
3. **Givet** at jeg skriver et negativt beløb eller tekst i et beløbsfelt, **når** jeg gemmer, **så** afviser systemet det og viser, hvad der skal rettes.

#### US-08 · Tilføje nye udgiftskategorier

> Som manager vil jeg kunne tilføje nye udgiftskategorier, så nye typer udgifter bliver registreret ens fra aften til aften.

**Prioritet:** Could · **Pain:** 2

Acceptkriterier:
1. **Givet** at en udgift ikke passer i nogen kategori, **når** jeg opretter en ny kategori, **så** kan den bruges med det samme.
2. **Givet** en kategori, der er brugt på tidligere aftener, **når** jeg vil fjerne den, **så** kan den kun skjules for nye registreringer, så gamle tal ikke ændres.

#### US-09 · Sætte mål for en god aften

> Som manager vil jeg kunne sætte et mål for gæstetal og resultat pr. ugedag, så aftener under målet bliver markeret.

**Prioritet:** Could · **Pain:** 5

Acceptkriterier:
1. **Givet** at jeg har sat et mål for betalende gæster om torsdagen, **når** en torsdag ligger under målet, **så** er den markeret i oversigten.
2. **Givet** at der ikke er sat et mål, **når** oversigten vises, **så** bliver ingen aftener markeret.

#### US-10 · Trække en måneds tal ud

> Som manager vil jeg kunne trække en måneds tal ud pr. åbningsdag, så tallene kan bruges i månedsregnskabet uden at blive tastet igen.

**Prioritet:** Could · **Pain:** 4

Acceptkriterier:
1. **Givet** en valgt måned, **når** jeg trækker tallene ud, **så** får jeg én linje pr. åbningsdag med indtægter pr. kilde, udgifter pr. kategori og resultat i et format, der kan åbnes i et regneark.
2. **Givet** udtrækket, **når** linjerne lægges sammen, **så** svarer summen til månedens total i systemet.

#### US-11 · Følge barsalget

> Som manager vil jeg kunne se barsalget i indebar og udebar pr. åbningsdag sammen med gæstetallet, så jeg kan følge, om baren sælger nok i forhold til antallet af gæster.

**Prioritet:** Must · **Pain:** 1, 5 · **Afhænger af:** Å-06

Acceptkriterier:
1. **Givet** en registreret aften, **når** jeg åbner barsalget, **så** ser jeg salget i indebar og udebar hver for sig, det samlede barsalg og barsalg pr. gæst (pr. betalende gæst og pr. gæst i alt).
2. **Givet** at jeg vælger en periode, **når** barsalget vises, **så** ser jeg barsalg og barsalg pr. gæst aften for aften.
3. **Givet** at barsalget for en aften ikke er registreret, **når** jeg åbner aftenen, **så** står der, at tallet mangler – det vises ikke som 0 kr.

#### US-12 · Planlægge bemanding ud fra tidligere aftener

> Som manager vil jeg kunne se gæstetal, barsalg og personaleudgift for tidligere sammenlignelige aftener (fx samme ugedag eller arrangør), så jeg kan planlægge bemandingen ud fra tal frem for mavefornemmelse.

**Prioritet:** Should · **Pain:** 5

Acceptkriterier:
1. **Givet** at jeg vælger en ugedag eller en arrangør, **når** listen vises, **så** ser jeg de tidligere aftener med gæstetal, barsalg og personaleudgift.
2. **Givet** listen, **når** den vises, **så** ser jeg for hver aften personaleudgiften som andel af aftenens omsætning.

#### US-13 · Se barens resultat

> Som manager vil jeg kunne se barens resultat pr. åbningsdag (barsalg minus de udgifter, der hører til baren), så jeg kan se, om baren giver overskud.

**Prioritet:** Could · **Pain:** 1, 5 · **Afhænger af:** Å-07

Acceptkriterier:
1. **Givet** at der er registreret udgifter, der hører til baren, **når** jeg åbner aftenen, **så** ser jeg barsalg, barens udgifter og barens resultat.
2. **Givet** at der ikke er registreret udgifter til baren, **når** jeg åbner aftenen, **så** vises barens resultat ikke, og der står, at udgifterne mangler.

### 3.2 Shift manager

#### US-14 · Registrere aftenens indtægter

> Som shift manager vil jeg kunne registrere aftenens indtægter fra entré, indebar, udebar og garderobe ved lukning, så tallene ligger ét sted samme nat.

**Prioritet:** Must · **Pain:** 1, 4 · **Afhænger af:** Å-01, Å-02, Å-03, Å-10

Acceptkriterier:
1. **Givet** en åbningsdag, **når** jeg registrerer beløbene og gemmer, **så** er de knyttet til aftenens dato og kan ses af de roller, der har adgang.
2. **Givet** at jeg skriver et negativt beløb eller tekst i et beløbsfelt, **når** jeg gemmer, **så** afviser systemet feltet og viser, hvad der skal rettes.
3. **Givet** at der allerede er registreret indtægter for aftenen, **når** jeg vil registrere igen, **så** åbner systemet den eksisterende registrering i stedet for at oprette en ny.

#### US-15 · Registrere gæstetal i faste kategorier

> Som shift manager vil jeg kunne registrere aftenens gæstetal opdelt i betalende gæster, gæsteliste, bakkemønt og ledsagere, så gæstetallet tælles på samme måde hver aften og kan sammenlignes.

**Prioritet:** Must · **Pain:** 2 · **Afhænger af:** Å-01, Å-06

Acceptkriterier:
1. **Givet** at jeg har registreret antal i hver kategori, **når** jeg gemmer, **så** viser systemet både antal betalende gæster og samlet antal gæster.
2. **Givet** at jeg er i tvivl om en kategori, **når** jeg registrerer gæstetal, **så** kan jeg se klubbens definition af kategorien ved feltet.
3. **Givet** at jeg skriver et negativt tal eller et decimaltal, **når** jeg gemmer, **så** afviser systemet det.

#### US-16 · Udfylde en struktureret night report

> Som shift manager vil jeg kunne udfylde en night report med faste felter (dato, event, lineup, arrangør, stemning, problemer og skader), koblet til aftenens tal, så den ikke skal mailes og gemmes i en mappe.

**Prioritet:** Must · **Pain:** 1, 3 · **Afhænger af:** Å-13, Å-15

Acceptkriterier:
1. **Givet** en åbningsdag, **når** jeg gemmer night reporten, **så** er den knyttet til samme aften som aftenens tal.
2. **Givet** at aftenen er oprettet på forhånd (US-19), **når** jeg åbner night reporten, **så** er event, arrangør og lineup udfyldt, og jeg kan rette dem ved ændringer (fx afbud).
3. **Givet** en gemt night report, **når** nogen søger på aftenens dato eller arrangør (US-21), **så** bliver night reporten fundet.

#### US-17 · Se, hvad der mangler, og afslutte aftenen

> Som shift manager vil jeg kunne se, hvad der mangler at blive registreret, før jeg afslutter aftenen, så manageren ved, at aftenens tal er komplette.

**Prioritet:** Should · **Pain:** 2, 4 · **Afhænger af:** Å-03

Acceptkriterier:
1. **Givet** at nogle tal eller felter mangler, **når** jeg prøver at afslutte aftenen, **så** viser systemet, hvad der mangler.
2. **Givet** at alt er udfyldt, **når** jeg afslutter aftenen, **så** er den markeret som afsluttet, og det fremgår, hvem der afsluttede den, og hvornår.

#### US-18 · Rette fejl i aftenens tal

> Som shift manager vil jeg kunne rette en fejl i aftenens tal, så resultatet bliver korrekt.

**Prioritet:** Should · **Pain:** 2 · **Afhænger af:** Å-04

Acceptkriterier:
1. **Givet** at aftenen ikke er afsluttet, **når** jeg retter et tal, **så** bliver aftenens resultat opdateret med det samme.
2. **Givet** at jeg har rettet et tal, **når** rettelsen er gemt, **så** kan manageren se den gamle og den nye værdi i historikken (US-06).

### 3.3 Booker

#### US-19 · Oprette kommende aftener

> Som booker vil jeg kunne oprette en kommende åbningsdag med dato, event, arrangør, lineup og entrépris, så aftenens grunddata kun tastes én gang, og navne på arrangører og DJs staves ens.

**Prioritet:** Should · **Pain:** 2, 3 · **Afhænger af:** Å-11, Å-14

Acceptkriterier:
1. **Givet** at arrangøren allerede findes, **når** jeg opretter aftenen, **så** kan jeg vælge den eksisterende arrangør i stedet for at oprette en ny.
2. **Givet** at aftenen er oprettet, **når** shift manageren åbner night reporten den aften, **så** er event, arrangør og lineup udfyldt på forhånd.

#### US-20 · Registrere artistudgifter

> Som booker vil jeg kunne registrere aftenens artistudgifter (DJ-honorar og ved internationale DJs også fly og hotel), så de er med i aftenens resultat allerede ved lukning.

**Prioritet:** Must · **Pain:** 1, 4 · **Afhænger af:** Å-01, Å-08

Acceptkriterier:
1. **Givet** en planlagt aften, **når** jeg registrerer DJ-honorar, fly og hotel, **så** indgår beløbene i aftenens udgifter i hver sin kategori.
2. **Givet** at en DJ melder afbud og bliver erstattet, **når** jeg ændrer lineup og honorar, **så** bliver aftenens udgifter og resultat opdateret.

#### US-21 · Søge i aftener og night reports

> Som booker vil jeg kunne søge i aftener og night reports på dato, periode, arrangør, DJ og event, så jeg hurtigt finder tidligere aftener uden at lede i en mappe.

**Prioritet:** Must · **Pain:** 3 · **Afhænger af:** Å-16

Acceptkriterier:
1. **Givet** at jeg søger på en arrangør, **når** resultatet vises, **så** ser jeg alle aftener med arrangøren, nyeste først, med dato, event og gæstetal.
2. **Givet** at jeg søger på en periode, **når** resultatet vises, **så** ser jeg alle aftener i perioden og kan åbne night reporten for hver af dem.
3. **Givet** at søgningen ikke finder noget, **når** resultatet vises, **så** står der, at der ingen aftener er.

#### US-22 · Se aftenens tal og night report samlet

> Som booker vil jeg kunne se en aftens tal og night report samlet ét sted, så jeg kan se sammenhængen mellem musik, stemning og salg (fx høj entré, men lavt barsalg).

**Prioritet:** Must · **Pain:** 1, 5 · **Afhænger af:** Å-12

Acceptkriterier:
1. **Givet** en afsluttet aften, **når** jeg åbner den, **så** ser jeg lineup, arrangør, stemning, problemer, gæstetal og indtægter fra entré og bar samme sted.
2. **Givet** at night reporten mangler for en aften, **når** jeg åbner aftenen, **så** står det tydeligt, at night reporten mangler.

#### US-23 · Vurdere arrangører og DJs

> Som booker vil jeg kunne se nøgletal for alle tidligere aftener med en bestemt arrangør eller DJ, så jeg kan vurdere dem ud fra tal frem for mavefornemmelse.

**Prioritet:** Must · **Pain:** 5 · **Afhænger af:** Å-06, Å-12, Å-15, Å-16

Acceptkriterier:
1. **Givet** en arrangør med flere tidligere aftener, **når** jeg åbner arrangøren, **så** ser jeg antal aftener, gennemsnitligt antal betalende gæster og gennemsnitlig omsætning fra entré og bar.
2. **Givet** arrangørens aftener, **når** listen vises, **så** kan jeg åbne night reporten for hver aften.
3. **Givet** at nøgletallene kun bygger på én aften, **når** de vises, **så** står det tydeligt.

#### US-24 · Sammenligne aftener

> Som booker vil jeg kunne sammenligne aftener på samme ugedag (fx torsdag mod torsdag) og pr. arrangør, så jeg kan se, hvilke koncepter der virker.

**Prioritet:** Must · **Pain:** 5 · **Afhænger af:** Å-16

Acceptkriterier:
1. **Givet** at jeg vælger en ugedag og en periode, **når** sammenligningen vises, **så** ser jeg aftenerne side om side med gæstetal, entré, barsalg og barsalg pr. gæst.
2. **Givet** at jeg vælger en arrangør, **når** sammenligningen vises, **så** ser jeg arrangørens aftener side om side med de samme tal.
3. **Givet** at nogle aftener er markeret med særlige forhold, **når** jeg sammenligner, **så** kan jeg udelade dem.

#### US-25 · Markere aftener med særlige forhold

> Som booker vil jeg kunne markere en aften med særlige forhold (fx skoleferie, helligdag eller firmafest), så den ikke giver et misvisende billede, når aftener sammenlignes.

**Prioritet:** Should · **Pain:** 5

Acceptkriterier:
1. **Givet** en aften, **når** jeg markerer den med et særligt forhold, **så** vises markeringen i oversigter og søgninger.
2. **Givet** markerede aftener, **når** nogen sammenligner aftener (US-04, US-24), **så** kan de markerede aftener udelades.

### 3.4 Dækning af pains

| Pain | Løses af |
|---|---|
| 1 Datagab | US-01, US-02, US-03, US-07, US-11, US-13, US-14, US-16, US-20, US-22 |
| 2 Uklar registrering | US-05, US-06, US-08, US-15, US-17, US-18, US-19 |
| 3 Søgning | US-16, US-19, US-21 |
| 4 Ventetid | US-01, US-03, US-07, US-10, US-14, US-17, US-20 |
| 5 Mavefornemmelse | US-02, US-04, US-09, US-11, US-12, US-13, US-22, US-23, US-24, US-25 |

---

## 4. Ikke-funktionelle krav

Vi har valgt tre kvalitetsattributter: **sikkerhed**, **brugervenlighed** og **korrekthed**. Tallene i målene er gruppens foreløbige mål, ikke fakta om klubben.

### 4.1 Sikkerhed

**Hvorfor:** Systemet samler klubbens økonomi ét sted – omsætning, DJ-honorarer og personaleudgifter – og bruges af tre roller med forskellige behov. Hvis tallene slipper ud, eller en rolle kan se eller ændre mere, end den skal, skader det klubben og tilliden til tallene.

| ID | Krav | Sådan måles det | Prioritet |
|---|---|---|---|
| NF-01 | Alle tal og funktioner kræver login. | Test af alle sider og funktioner uden login: 0 viser data. | Must |
| NF-02 | Hver rolle kan kun se og gøre det, rolletabellen i afsnit 2 tillader. | Test af alle funktioner for hver af de tre roller: 0 tilfælde, hvor en rolle kan se eller ændre noget uden for sin adgang. | Must |
| NF-03 | Alle registreringer og rettelser kan spores til en bruger og et tidspunkt. | Test: 100 % af registreringerne og rettelserne i testen står i historikken med bruger og tidspunkt. | Must |

### 4.2 Brugervenlighed

**Hvorfor:** Registreringen sker ved lukning om natten efter en lang vagt. Er den besværlig, bliver tallene ikke registreret, og så består datagabet (pain 1 og 2). Manageren og bookeren skal også hurtigt kunne finde svar – ellers vender de tilbage til mavefornemmelsen.

| ID | Krav | Sådan måles det | Prioritet |
|---|---|---|---|
| NF-04 | En shift manager kan registrere en hel aften (indtægter, gæstetal og night report) på højst 10 minutter. | Brugertest med en realistisk testaften: tid fra start til afsluttet aften. Foreløbigt mål, som valideres med Natklubben (Å-05). | Must |
| NF-05 | Manageren kan se en åbningsdags resultat på under 2 sekunder efter at have valgt dagen. | 10 målinger med et års testdata (ca. 156 åbningsdage): alle under 2 sekunder. | Must |
| NF-06 | En ny bruger kan løse sin rolles hovedopgave uden hjælp efter en introduktion på højst 10 minutter. | Brugertest med én person pr. rolle: 3 af 3 gennemfører hovedopgaven uden hjælp. | Should |

### 4.3 Korrekthed

**Hvorfor:** Formålet med systemet er tal, der er rigtige og kan sammenlignes fra aften til aften (pain 2). Er resultatet forkert, træffer ledelsen beslutninger på et forkert grundlag, og tilliden til systemet forsvinder.

| ID | Krav | Sådan måles det | Prioritet |
|---|---|---|---|
| NF-07 | Resultatet for en aften er præcis indtægter minus udgifter. | Kontrolberegning på mindst 10 testaftener med kendte tal: 0 kr. i afvigelse. | Must |
| NF-08 | Ugyldige tal og dobbeltregistreringer bliver afvist (negative beløb, tekst i beløbsfelter, decimaltal i gæstetal, to registreringer af samme aftens indtægter). | Test af alle indtastningsfelter: 100 % af de ugyldige testværdier bliver afvist. | Must |
| NF-09 | Gemte tal går ikke tabt. | Test: tallene findes stadig efter genstart af systemet, og gendannelse fra backup er afprøvet mindst én gang før idriftsættelse. | Must |

### 4.4 Klar til produktion

Systemet skal kunne tages i brug, uden at brugerne oplever fejl eller sikkerhedshuller. Det gælder hele systemet:

| ID | Krav | Sådan måles det | Prioritet |
|---|---|---|---|
| NF-10 | Ingen kendte fejl ved idriftsættelse. | Alle acceptkriterier for Must-stories er testet og bestået, og der er 0 åbne fejl på fejllisten. | Must |
| NF-11 | Ingen kendte sikkerhedshuller ved idriftsættelse. | NF-01 og NF-02 er bestået, og en sikkerhedsgennemgang efter en anerkendt tjekliste (fx OWASP Top 10) har 0 åbne fund. | Must |

Testresultaterne og sikkerhedsgennemgangen gemmes, så det kan dokumenteres, at systemet er klar til produktion.

### 4.5 Bevidst lavere prioritet

- **Ydeevne og skalerbarhed:** Datamængden er lille – tre åbningsdage om ugen giver omkring 156 aftener om året – og brugerne er få. Vi stiller kun kravet i NF-05.
- **Tilgængelighed:** Vi kræver ikke drift døgnet rundt med garanti. Systemet skal virke, når der tælles op efter lukning, og er det nede, skal tallene kunne registreres bagefter.
- **Modificerbarhed:** Systemet laves til én klub. Vi prioriterer ikke, at det kan tilpasses andre klubber. Nye udgiftskategorier klares som en funktion (US-08).
- **Integration:** Ingen automatisk udveksling med kasse, betalingsterminaler eller regnskab i første version (afsnit 6).

---

## 5. Data

### 5.1 Data og hvor de kommer fra i dag

| Data | Indhold | Hvor det kommer fra i dag | Registreres af (forslag) |
|---|---|---|---|
| **Åbningsdag (aften)** | Dato, ugedag, aldersgrænse (torsdag 18+, fredag og lørdag 21+), entrépris, særlige forhold, status (planlagt/afsluttet) | Datoen står i night reporten og i Excel-arket. Åbningsdage, aldersgrænser og entrépris er klubbens faste regler. Særlige forhold registreres ikke i dag. | Booker opretter, shift manager afslutter |
| **Event** | Navn/koncept og genre | Bookerens planlægning og månedsprogrammet. Står også i night reporten. | Booker |
| **Lineup** | De DJs, der spiller (lokale og internationale) | Bookerens aftaler med DJs og agenter (mail, telefon, kontrakt). Står i night reporten. | Booker (shift manager retter ved afbud) |
| **Arrangør (event crew)** | Navn og de aftener, arrangøren har stået for | Night reporten – der søges på arrangør i mappen. | Booker |
| **Indtægter** | Beløb fra entré, indebar, udebar og garderobe pr. aften | Optælling ved lukning. Indebar, udebar og garderobe står i shift managerens Excel-ark, som bruges til månedsregnskabet. Det er uklart, hvor entréindtægten registreres (Å-02). | Shift manager |
| **Udgifter** | Beløb pr. kategori: DJ-honorar, fly, hotel, personale og øvrige | Månedsregnskabet. Honorar, fly og hotel aftales ved booking. | Booker (artist), manager (personale og øvrige) |
| **Gæstetal** | Antal betalende gæster, gæsteliste, bakkemønt og ledsagere | Betalende gæster indgår i aftenens tal, men det er uafklaret, hvem der registrerer gæstetallet, og hvad der tælles med (Å-01, Å-06). | Shift manager |
| **Night report** | Dato, event, lineup, arrangør, stemning, problemer og skader | Dokument, som shift manageren mailer efter hver aften. Gemmes i en mappe og findes på dato eller arrangør. | Shift manager |
| **Brugere og roller** | Bruger, rolle og om brugeren er aktiv | Findes ikke i dag. | Manager |
| **Historik** | Hvem registrerede eller rettede hvad og hvornår, med gammel og ny værdi | Findes ikke i dag. | Systemet (automatisk) |
| **Mål (Could)** | Mål for gæstetal og resultat pr. ugedag | Findes ikke i dag. Bookeren bruger erfaringstal: 250 betalende gæster er lavt, 600–700 er en god aften. | Manager |

### 5.2 Beregnede tal

- Resultat pr. aften = indtægter i alt minus udgifter i alt.
- Barsalg pr. gæst og omsætning pr. gæst – både pr. betalende gæst og pr. gæst i alt, indtil Å-06 er afklaret.
- Personaleudgift som andel af omsætningen.
- Gennemsnit pr. ugedag, arrangør, DJ og periode.
- Summer pr. periode, fx en måned.

### 5.3 Begreber

| Begreb | Betydning i dette dokument |
|---|---|
| Åbningsdag / aften | En dato, hvor klubben har åbent: torsdag, fredag eller lørdag (ekstra events, se Å-14). |
| Resultat (overskud/tab) | Aftenens indtægter minus de udgifter, der er registreret på aftenen. Om faste udgifter skal med, afklares i Å-07. |
| Indtægtskilder | Entré, indebar, udebar og garderobe. |
| Gæstekategorier | Betalende gæster, gæsteliste, bakkemønt (gratis entré +1 til stamgæster) og ledsagere. Definitionerne afklares i Å-06. |
| Night report | Shift managerens rapport om aftenen: dato, event, lineup, arrangør, stemning, problemer og skader. |
| Arrangør (event crew) | Ekstern gruppe, der står for en aften. |
| Lineup | De DJs, der spiller på aftenen. |
| Særlige forhold | Noget, der gør en aften svær at sammenligne med andre, fx skoleferie, helligdag eller firmafest. |
| Afsluttet aften | En aften, hvor shift manageren har registreret tal og night report og markeret aftenen som afsluttet. |

### 5.4 Regler for data

- En aften registreres på den dato, den starter, selv om der tælles op efter midnat.
- Alle beløb registreres i kroner. Om de er med eller uden moms, afklares i Å-09.
- Et tal, der ikke er registreret, vises som "mangler" – aldrig som 0.
- Systemet gemmer kun antal gæster – ingen oplysninger om de enkelte gæster.
- En kategori, der er brugt, kan ikke slettes, så gamle tal ikke ændres (US-08).

---

## 6. Afgrænsning

Systemet skal **ikke** (svarer til Won't i MoSCoW):

- have ejerne som brugere – manageren dækker ledelsens behov for overblik,
- sælge billetter eller tage imod entrébetaling,
- fungere som kasseapparat eller håndtere betalinger – tallene registreres efter optællingen,
- lave markedsføring (månedsprogram, Resident Advisor, sociale medier eller DJ-tekster),
- håndtere bookingaftaler og kontrakter med DJs og agenter – kun de udgifter, aftalerne giver,
- planlægge vagter eller beregne løn – det viser tal, som manageren kan bruge til at planlægge bemandingen,
- erstatte bogføringen eller månedsregnskabet – resultatet pr. aften er et ledelsesoverblik, ikke et officielt regnskab,
- hente tal automatisk fra kasse, betalingsterminaler, bank eller regnskab i første version (se Å-18),
- styre lager eller varebestilling til barerne,
- registrere oplysninger om enkelte gæster, fx navne på gæstelisten,
- lave budgetter eller forudsige kommende aftener.

---

## 7. Åbne spørgsmål til Natklubben

### Registrering og ansvar

| ID | Spørgsmål | Hvorfor det er vigtigt | Påvirker |
|---|---|---|---|
| Å-01 | Hvem registrerer hvert tal: entré, indebar, udebar, garderobe, gæstetal og de enkelte udgifter? | Rollefordelingen i user stories og afsnit 5 er gruppens forslag. Uden en fast fordeling består pain 2. | US-07, US-14, US-15, US-20 |
| Å-02 | Hvor registreres entréindtægten i dag? | Ifølge interviewet indeholder Excel-arket til månedsregnskabet kun indebar, udebar og garderobe. | US-14 |
| Å-03 | Kan alle tal kendes ved lukning, eller kommer nogle først senere? Hvornår skal aftenens tal senest være registreret? | Afgør, hvornår resultatet kan vises, og om aftenen kan afsluttes ved lukning. | US-01, US-14, US-17 |
| Å-04 | Hvem må rette tal, efter at aftenen er afsluttet? | Rettelser skal være tydelige og kunne spores. | US-18 |
| Å-05 | Hvor foregår optællingen, hvad har shift manageren ved hånden (fx telefon eller computer), og hvor lang tid må registreringen højst tage? | Afgør, om målet i NF-04 er realistisk. | NF-04 |

### Gæstetal

| ID | Spørgsmål | Hvorfor det er vigtigt | Påvirker |
|---|---|---|---|
| Å-06 | Tælles gæsteliste, bakkemønt og ledsagere med i gæstetallet? Hvordan defineres "betalende gæst" og "ledsager"? | Interviewet nævner, at gæsteliste og bakkemønt indgår i aftenens tal, men ikke hvordan. Systemet registrerer kategorierne hver for sig, men definitionerne skal være ens hver aften. | US-11, US-15, US-23 |

### Udgifter og resultat

| ID | Spørgsmål | Hvorfor det er vigtigt | Påvirker |
|---|---|---|---|
| Å-07 | Hvilke udgifter kan henføres til én aften (fx DJ-honorar, personale, fly og hotel)? Skal faste udgifter (fx husleje) fordeles på åbningsdagene eller holdes udenfor? | Holdes de udenfor, viser systemet aftenens dækningsbidrag – ikke det fulde overskud. | US-01, US-02, US-07, US-13 |
| Å-08 | Hvordan fordeles udgifter, der dækker flere aftener (fx hotel til en DJ, der spiller to aftener, eller halvt honorar betalt på forhånd)? | Ellers bliver én aften for dyr og en anden for billig. | US-07, US-20 |
| Å-09 | Registreres beløb med eller uden moms? | Tallene skal kunne sammenlignes med månedsregnskabet. | Alle beløb |
| Å-10 | Er der andre indtægtskilder pr. aften end entré, indebar, udebar og garderobe? | Mangler en kilde, bliver resultatet for lavt. | US-14 |
| Å-11 | Har en aften én entrépris eller flere (fx afhængigt af tidspunkt eller rabat)? | Afgør, hvordan en entréændring kan måles. | US-04, US-19 |

### Adgang og personoplysninger

| ID | Spørgsmål | Hvorfor det er vigtigt | Påvirker |
|---|---|---|---|
| Å-12 | Må bookeren se overskud/tab og udgifter som DJ-honorarer og personaleudgifter, eller kun gæstetal og indtægter? | Afgør rolletabellen i afsnit 2. | Afsnit 2, US-05, US-22, US-23 |
| Å-13 | Må night reportens felt om problemer og skader indeholde oplysninger om personer (gæster eller ansatte)? | Hvis ja, kræver det særlige regler for, hvem der må se dem, og hvornår de slettes. | US-16, NF-02 |

### Aftener og historik

| ID | Spørgsmål | Hvorfor det er vigtigt | Påvirker |
|---|---|---|---|
| Å-14 | Skal early events og koncerter registreres som åbningsdage? Kan én dato have flere events eller arrangører? | Ifølge interviewet holder klubben også early events og kommende koncerter. | US-19, afsnit 5 |
| Å-15 | Skal stemning angives på en fast skala (fx 1–5) med en kommentar eller som fri tekst? | En fast skala gør aftener lettere at sammenligne. | US-16, US-23 |
| Å-16 | Skal tidligere night reports og Excel-tal flyttes ind i systemet, og hvor langt tilbage? | Søgning, sammenligning og vurdering af arrangører kræver historik. | US-21, US-23, US-24 |

### Validering

| ID | Spørgsmål | Hvorfor det er vigtigt | Påvirker |
|---|---|---|---|
| Å-17 | Hvilke nøgletal vil manageren helst se ud over resultatet pr. aften? | Blev ikke dækket i interviewet og kan give nye user stories. | Afsnit 3.1 |
| Å-18 | Hvilke systemer bruges i dag til kasse, entré og garderobe, og kan de levere tallene som udtræk? | Ikke en del af første version, men vigtigt for analysen af den nuværende arkitektur og for senere udvidelser. | Afsnit 6 |
| Å-19 | Kan manageren og en shift manager bekræfte deres behov direkte? | Interviewet var med bookeren, så behovene for de andre roller bygger på andenhåndsviden. | Alle user stories |
