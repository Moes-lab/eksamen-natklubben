# Feature Specification: Resultat pr. åbningsdag for Natklubben

**Feature Branch**: `001-resultat-pr-aften`

**Created**: 2026-12-07

**Status**: Draft

**Input**: User description: "Hele systemkravet i `_resources/team/systemkrav.md` (v0.2): alle 25 user stories, ikke-funktionelle krav NF-01–NF-11, data, afgrænsning og åbne spørgsmål."

> Klubben er anonym og kaldes Natklubben. Personer omtales kun med deres rolle.
> User story-numre (US-xx), krav (NF-xx) og åbne spørgsmål (Å-xx) henviser til systemkravet.
> Prioritet følger MoSCoW: Must = P1, Should = P2, Could = P3.

## Formål

Natklubben kan ikke se, hvilke åbningsdage der giver overskud, og hvor tabene opstår. Aftenens tal
ligger spredt: lineup og stemning i en night report på mail, salgstal i et regneark og udgifterne
først i månedsregnskabet. Løsningen samler aftenens indtægter, udgifter, gæstetal og night report ét
sted og viser overskud eller tab pr. åbningsdag samme nat. Bookeren og manageren kan søge i og
sammenligne tidligere aftener og vurdere dem ud fra samlede tal frem for mavefornemmelse.

**Pains:** 1 Datagab · 2 Uklar registrering · 3 Søgning · 4 Ventetid · 5 Mavefornemmelse.

## Clarifications

### Session 2026-12-07

- Referencegrundlag: Tre faktiske night reports fra Natklubben (modtaget 2026-12-07) blev gennemgået i anonymiseret form. Rapporterne
  er fri tekst på engelsk med et talafsnit (Main bar = indebar, Backyard = udebar, Entrance =
  entré, Wardrobe = garderobe, Total) samt kassedifference, byttepenge ved start og kontant i alt
  for indebaren og en liste med noter til opfølgning. Beløb har øre. Rapporterne indeholder hverken
  gæstetal eller udgifter. Fund, der er indarbejdet i spec'en:
  - Totalen tastes i dag i hånden og er forkert i én af tre rapporter (kontant i alt var lagt
    oven i omsætningen) → totaler beregnes altid af systemet (FR-018).
  - Garderobetallet kunne ikke aflæses en aften ("could not print"), mens udebaren var lukket
    en anden aften (0 kr.) → "mangler" og "lukket (0 kr.)" er to forskellige registreringer
    (FR-035).
  - Kassedifferencen kan være negativ → undtagelse i valideringen (FR-015, FR-036).
  - En lørdag havde 18+ og 60 kr. i entré → aldersgrænse og entrépris er pr. aften (FR-004).
  - En dato havde et early event (koncert) efterfulgt af klubaften med fælles tal → én
    åbningsdag kan have flere events (Å-14).
- Q: Hvilke udgifter skal indgå, når systemet beregner overskud eller tab for en åbningsdag?
  (Å-07) → A: C – begge dele vises side om side: dækningsbidrag (indtægter minus aftenens egne
  udgifter) og fuldt resultat (dækningsbidrag minus en ligelig andel af månedens faste udgifter).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Adgang med roller (Priority: P1)

Manageren opretter brugere og giver dem rollen manager, shift manager eller booker. Hver bruger ser
og gør kun det, rollen tillader. Dækker US-05.

**Why this priority**: Alle andre forløb kræver login og roller. Systemet samler klubbens økonomi,
så ingen tal må kunne ses uden login (pain 2, NF-01, NF-02).

**Independent Test**: Manageren opretter én bruger pr. rolle. Hver bruger logger ind og forsøger
alle funktioner. Kun de tilladte lykkes, og en person uden login ser ingen tal.

**Acceptance Scenarios**:

1. **Given** at manageren har oprettet en bruger med en rolle, **When** brugeren logger ind,
   **Then** har brugeren kun adgang til det, rollen må se og gøre (se Rolleadgang).
2. **Given** en person, der ikke er logget ind, **When** personen prøver at åbne systemet,
   **Then** bliver personen bedt om at logge ind og ser ingen tal.
3. **Given** at en medarbejder stopper, **When** manageren deaktiverer brugeren, **Then** kan
   brugeren ikke længere logge ind, men det, brugeren har registreret, bevares.

---

### User Story 2 - Registrere aftenen ved lukning (Priority: P1)

Shift manageren registrerer ved lukning aftenens indtægter (entré, indebar, udebar, garderobe),
gæstetal i faste kategorier og en struktureret night report, der er koblet til aftenens tal.
Dækker US-14, US-15 og US-16.

**Why this priority**: Uden aftenens tal kan intet resultat vises. Registreringen lukker datagabet
og erstatter night reporten på mail og regnearket (pain 1, 2, 3, 4).

**Independent Test**: En shift manager registrerer en realistisk testaften fra start til slut.
Tallene og night reporten kan derefter ses samlet på aftenens dato.

**Acceptance Scenarios**:

1. **Given** en åbningsdag, **When** shift manageren registrerer indtægterne og gemmer, **Then**
   er de knyttet til aftenens dato og kan ses af de roller, der har adgang.
2. **Given** at shift manageren skriver et negativt beløb eller tekst i et beløbsfelt, **When**
   der gemmes, **Then** afvises feltet, og det vises, hvad der skal rettes.
3. **Given** at der allerede er registreret indtægter for aftenen, **When** shift manageren vil
   registrere igen, **Then** åbnes den eksisterende registrering i stedet for en ny.
4. **Given** at antal er registreret i hver gæstekategori, **When** der gemmes, **Then** vises
   både antal betalende gæster og samlet antal gæster.
5. **Given** at shift manageren er i tvivl om en gæstekategori, **When** gæstetal registreres,
   **Then** kan klubbens definition af kategorien ses ved feltet.
6. **Given** et negativt tal eller et decimaltal i et gæstetal, **When** der gemmes, **Then**
   afvises det.
7. **Given** en åbningsdag, **When** night reporten gemmes, **Then** er den knyttet til samme
   aften som aftenens tal.
8. **Given** at aftenen er oprettet på forhånd (User Story 7), **When** night reporten åbnes,
   **Then** er event, arrangør og lineup udfyldt og kan rettes ved ændringer (fx afbud).
9. **Given** en gemt night report, **When** nogen søger på aftenens dato eller arrangør, **Then**
   bliver night reporten fundet.
10. **Given** at udebaren var lukket, **When** shift manageren markerer den som lukket, **Then**
    tæller den som 0 kr. Hvis et tal ikke kunne aflæses (fx kassen kunne ikke printe), **Then**
    registreres det som "mangler" med en begrundelse, og resultatet er foreløbigt.

---

### User Story 3 - Registrere aftenens udgifter (Priority: P1)

Bookeren registrerer artistudgifter (DJ-honorar og ved internationale DJs også fly og hotel).
Manageren registrerer og retter øvrige udgifter i faste kategorier, fx personale – også når en
udgift først kendes senere. Dækker US-20 og US-07.

**Why this priority**: Uden udgifter er resultatet kun omsætning. Udgifterne kendes i dag først i
månedsregnskabet (pain 1, 4).

**Independent Test**: Der registreres artist- og personaleudgifter på en testaften. Aftenens
udgifter viser beløbene i hver sin kategori, og en senere tilføjet udgift ændrer resultatet.

**Acceptance Scenarios**:

1. **Given** en planlagt aften, **When** bookeren registrerer DJ-honorar, fly og hotel, **Then**
   indgår beløbene i aftenens udgifter i hver sin kategori.
2. **Given** at en DJ melder afbud og bliver erstattet, **When** bookeren ændrer lineup og
   honorar, **Then** opdateres aftenens udgifter og resultat.
3. **Given** en åbningsdag, **When** manageren registrerer en udgift i en kategori, fx personale,
   **Then** indgår beløbet i aftenens udgifter og resultat.
4. **Given** en aften, der allerede er afviklet, **When** manageren registrerer en udgift, der
   først er kendt senere, **Then** opdateres aftenens resultat.
5. **Given** et negativt beløb eller tekst i et beløbsfelt, **When** der gemmes, **Then** afvises
   det, og det vises, hvad der skal rettes.

---

### User Story 4 - Se overskud eller tab pr. åbningsdag (Priority: P1)

Manageren ser resultatet for hver åbningsdag, fordelt på indtægtskilder og udgiftskategorier, ser
alle åbningsdage i en periode og følger barsalget i forhold til gæstetallet. Dækker US-01, US-02,
US-03 og US-11.

**Why this priority**: Dette er kerneværdien. Ledelsen skal ikke vente på månedsregnskabet for at
vide, om en aften gav overskud, og hvor tabet opstår (pain 1, 4, 5).

**Independent Test**: Med registrerede testaftener (kendte tal) åbner manageren en aften og en
måned. Resultat, fordeling og barsalg pr. gæst stemmer med kontrolberegningen.

**Acceptance Scenarios**:

1. **Given** at en aftens indtægter og udgifter er registreret, **When** manageren åbner aftenen,
   **Then** vises samlede indtægter, aftenens udgifter, dækningsbidraget, aftenens andel af
   månedens faste udgifter og det fulde resultat side om side.
2. **Given** at der mangler tal for aftenen, **When** manageren åbner den, **Then** er resultatet
   markeret som foreløbigt, og det står, hvilke tal der mangler.
3. **Given** at et tal er rettet, **When** aftenen åbnes igen, **Then** er resultatet beregnet ud
   fra de nyeste tal.
4. **Given** en registreret aften, **When** resultatet åbnes, **Then** vises beløbet for hver
   indtægtskilde og hver udgiftskategori for sig, og posterne giver lagt sammen præcis resultatet.
5. **Given** en valgt periode, **When** oversigten vises, **Then** står alle åbningsdage i
   perioden med dato, ugedag, event og resultat, dage med underskud er tydeligt markeret som tab,
   og periodens samlede indtægter, udgifter og resultat vises.
6. **Given** en registreret aften, **When** barsalget åbnes, **Then** vises indebar og udebar
   hver for sig, samlet barsalg og barsalg pr. betalende gæst og pr. gæst i alt.
7. **Given** en valgt periode, **When** barsalget vises, **Then** vises barsalg og barsalg pr.
   gæst aften for aften.
8. **Given** at barsalget for en aften ikke er registreret, **When** aftenen åbnes, **Then** står
   der, at tallet mangler – det vises ikke som 0 kr.

---

### User Story 5 - Finde og vurdere tidligere aftener (Priority: P1)

Bookeren søger i aftener og night reports, ser en aftens tal og night report samlet, ser nøgletal
for en arrangør eller DJ og sammenligner aftener på samme ugedag eller pr. arrangør. Dækker US-21,
US-22, US-23 og US-24.

**Why this priority**: Bookeren planlægger programmet og vurderer i dag arrangører og DJs ud fra
erfaring og en mappe med night reports (pain 3, 5).

**Independent Test**: Med testaftener for flere arrangører søger bookeren på en arrangør, åbner en
aften og sammenligner torsdage. Resultaterne stemmer med testdataene.

**Acceptance Scenarios**:

1. **Given** at bookeren søger på en arrangør, **When** resultatet vises, **Then** vises alle
   aftener med arrangøren, nyeste først, med dato, event og gæstetal.
2. **Given** at bookeren søger på en periode, **When** resultatet vises, **Then** vises alle
   aftener i perioden, og night reporten kan åbnes for hver af dem.
3. **Given** at søgningen ikke finder noget, **When** resultatet vises, **Then** står der, at der
   ingen aftener er.
4. **Given** en afsluttet aften, **When** bookeren åbner den, **Then** vises lineup, arrangør,
   stemning, problemer, gæstetal og indtægter fra entré og bar samme sted.
5. **Given** at night reporten mangler for en aften, **When** aftenen åbnes, **Then** står det
   tydeligt, at night reporten mangler.
6. **Given** en arrangør med flere tidligere aftener, **When** bookeren åbner arrangøren, **Then**
   vises antal aftener, gennemsnitligt antal betalende gæster og gennemsnitlig omsætning fra entré
   og bar, og night reporten kan åbnes for hver aften.
7. **Given** at nøgletallene kun bygger på én aften, **When** de vises, **Then** står det tydeligt.
8. **Given** at bookeren vælger en ugedag og en periode eller en arrangør, **When**
   sammenligningen vises, **Then** vises aftenerne side om side med gæstetal, entré, barsalg og
   barsalg pr. gæst.
9. **Given** at nogle aftener er markeret med særlige forhold, **When** der sammenlignes, **Then**
   kan de udelades.

---

### User Story 6 - Komplet og sporbar registrering (Priority: P2)

Shift manageren ser, hvad der mangler, før aftenen afsluttes, og kan rette fejl, før aftenen er
afsluttet. Manageren ser, hvem der har registreret og rettet tal og hvornår. Dækker US-17, US-18
og US-06.

**Why this priority**: Gør det tydeligt, hvem der står for hvilke tal, og hvornår en aften er
komplet (pain 2, 4). Registrering og resultat virker uden, derfor P2. Selve sporingen af
registreringer er dog et Must-krav (NF-03) og indgår allerede i P1.

**Independent Test**: En shift manager forsøger at afslutte en ufuldstændig aften, udfylder det
manglende, retter et tal og afslutter. Manageren ser rettelsen i historikken.

**Acceptance Scenarios**:

1. **Given** at nogle tal eller felter mangler, **When** shift manageren prøver at afslutte
   aftenen, **Then** vises, hvad der mangler.
2. **Given** at alt er udfyldt, **When** aftenen afsluttes, **Then** er den markeret som
   afsluttet med hvem der afsluttede den, og hvornår.
3. **Given** at aftenen ikke er afsluttet, **When** shift manageren retter et tal, **Then**
   opdateres aftenens resultat med det samme.
4. **Given** en registreret aften, **When** manageren åbner historikken, **Then** vises, hvem der
   registrerede hvert tal, og hvornår.
5. **Given** at et tal er rettet, **When** manageren åbner historikken, **Then** vises gammel og
   ny værdi, hvem der rettede, og hvornår.

---

### User Story 7 - Planlægge aftener og sammenligne retvisende (Priority: P2)

Bookeren opretter kommende aftener med dato, event, arrangør, lineup og entrépris og markerer
aftener med særlige forhold. Manageren sammenligner aftener før og efter en ændring og ser
tidligere sammenlignelige aftener som grundlag for bemanding. Dækker US-19, US-25, US-04 og US-12.

**Why this priority**: Grunddata tastes kun én gang, navne staves ens, og sammenligninger bliver
retvisende (pain 2, 3, 5). Kerneforløbene virker uden, derfor P2.

**Independent Test**: Bookeren opretter en kommende aften med en eksisterende arrangør og markerer
en tidligere aften som helligdag. Manageren sammenligner torsdage før og efter en prisændring med
og uden den markerede aften.

**Acceptance Scenarios**:

1. **Given** at arrangøren allerede findes, **When** bookeren opretter aftenen, **Then** kan den
   eksisterende arrangør vælges i stedet for at oprette en ny.
2. **Given** at aftenen er oprettet, **When** shift manageren åbner night reporten den aften,
   **Then** er event, arrangør og lineup udfyldt på forhånd.
3. **Given** en aften, **When** bookeren markerer den med et særligt forhold, **Then** vises
   markeringen i oversigter og søgninger.
4. **Given** at manageren vælger en ugedag og to perioder (før og efter en ændring), **When** der
   sammenlignes, **Then** vises for hver periode antal aftener, gennemsnitligt gæstetal,
   gennemsnitlig omsætning fra entré og bar og den entrépris, der gjaldt.
5. **Given** markerede aftener, **When** der sammenlignes, **Then** kan de udelades.
6. **Given** at manageren vælger en ugedag eller en arrangør, **When** listen over tidligere
   aftener vises, **Then** vises gæstetal, barsalg, personaleudgift og personaleudgift som andel af
   omsætningen for hver aften.

---

### User Story 8 - Udvidet styring (Priority: P3)

Manageren tilføjer nye udgiftskategorier, sætter mål for gæstetal og resultat pr. ugedag, trækker
en måneds tal ud til månedsregnskabet og ser barens resultat pr. aften. Dækker US-08, US-09, US-10
og US-13.

**Why this priority**: Nyttigt, men systemet giver fuld værdi uden (Could).

**Independent Test**: Manageren opretter en kategori, sætter et mål for torsdage, trækker en
måned ud og åbner barens resultat for en aften med registrerede barudgifter.

**Acceptance Scenarios**:

1. **Given** at en udgift ikke passer i nogen kategori, **When** manageren opretter en ny
   kategori, **Then** kan den bruges med det samme.
2. **Given** en kategori, der er brugt på tidligere aftener, **When** manageren vil fjerne den,
   **Then** kan den kun skjules for nye registreringer, så gamle tal ikke ændres.
3. **Given** et mål for betalende gæster om torsdagen, **When** en torsdag ligger under målet,
   **Then** er den markeret i oversigten. Uden mål markeres ingen aftener.
4. **Given** en valgt måned, **When** tallene trækkes ud, **Then** fås én linje pr. åbningsdag med
   indtægter pr. kilde, udgifter pr. kategori og resultat i et format, der kan åbnes i et
   regneark, og summen svarer til månedens total i systemet.
5. **Given** registrerede barudgifter, **When** manageren åbner aftenen, **Then** vises barsalg,
   barens udgifter og barens resultat. Uden barudgifter vises barens resultat ikke, og det står,
   at udgifterne mangler.

---

### Edge Cases

- Optællingen sker efter midnat: aftenen registreres på den dato, den starter.
- En aften har slet ingen registreringer: den vises med alle tal som "mangler" og intet resultat.
- Et tal er ikke registreret: det vises som "mangler" – aldrig som 0 – og resultatet er foreløbigt.
- Samme aftens indtægter forsøges registreret to gange: den eksisterende registrering åbnes.
- En DJ melder afbud efter oprettelse: lineup og honorar rettes, og resultatet opdateres.
- En udgift dækker flere aftener (fx hotel til en DJ, der spiller to aftener): udgiften fordeles
  ligeligt på de berørte aftener, indtil Å-08 er afklaret.
- To brugere retter samme tal: den sidst gemte værdi gælder, og begge rettelser står i historikken.
- En deaktiveret bruger: kan ikke logge ind, men vedkommendes registreringer og historik bevares.
- En rolle forsøger en funktion uden for sin adgang: handlingen afvises, og der vises ingen data.
- Søgning uden resultat: det står, at der ingen aftener er.
- Nøgletal bygger på én aften: det står tydeligt ved nøgletallene.
- En brugt udgiftskategori skal fjernes: den kan kun skjules, så gamle tal ikke ændres.
- Systemet er utilgængeligt ved lukning: tallene kan registreres bagefter på aftenens dato.
- En indtægtskilde var lukket (fx udebaren pga. sygdom eller vejr): den registreres som lukket og
  tæller 0 kr. – ikke som "mangler".
- Et tal kunne ikke aflæses (fx kassen kunne ikke printe): det registreres som "mangler" med en
  begrundelse og kan tilføjes senere.
- Kassedifferencen er negativ: den accepteres, fordi en difference kan gå begge veje.
- En dato har et early event og en klubaften: begge events hører til samme åbningsdag med fælles
  tal.
- Månedens faste udgifter er ikke registreret endnu: dækningsbidraget vises, og det fulde resultat
  står som "mangler faste udgifter".
- Der tilføjes en åbningsdag i en måned med registrerede faste udgifter: andelen pr. åbningsdag
  beregnes igen for hele måneden, og ændringen kan ses i historikken.

## Requirements *(mandatory)*

### Functional Requirements

**Adgang og roller**

- **FR-001**: Systemet SKAL kræve login for alle tal og funktioner (US-05, NF-01).
- **FR-002**: Manageren SKAL kunne oprette brugere, give dem én af rollerne manager, shift manager
  eller booker og deaktivere dem. En deaktiveret bruger kan ikke logge ind, men vedkommendes
  registreringer bevares (US-05).
- **FR-003**: Hver rolle SKAL kun kunne se og gøre det, Rolleadgang tillader (NF-02).

**Åbningsdage og grunddata**

- **FR-004**: Systemet SKAL have én åbningsdag pr. dato med ugedag, aldersgrænse, entrépris,
  eventuelle særlige forhold og status (planlagt eller afsluttet). Aldersgrænsen foreslås ud fra
  ugedagen (torsdag 18+, fredag og lørdag 21+), men aldersgrænse og entrépris SKAL kunne ændres
  for den enkelte aften.
- **FR-005**: Bookeren SKAL kunne oprette kommende åbningsdage med dato, event, arrangør, lineup og
  entrépris og vælge eksisterende arrangører og DJs i stedet for at oprette dem igen (US-19).
- **FR-006**: Bookeren SKAL kunne markere en åbningsdag med et særligt forhold (fx skoleferie,
  helligdag, firmafest), og markeringen SKAL vises i oversigter og søgninger (US-25).

**Registrering ved lukning**

- **FR-007**: Shift manageren SKAL kunne registrere indtægter fra entré, indebar, udebar og
  garderobe for en åbningsdag. En åbningsdag kan kun have én registrering af indtægter (US-14).
- **FR-008**: Shift manageren SKAL kunne registrere gæstetal i kategorierne betalende,
  gæsteliste, bakkemønt og ledsagere. Systemet SKAL vise antal betalende og samlet antal gæster og
  klubbens definition af hver kategori ved feltet (US-15).
- **FR-009**: Shift manageren SKAL kunne udfylde en night report med dato, event, lineup,
  arrangør, stemning, aftenens forløb (fri tekst), problemer og skader samt noter til opfølgning
  (fx reparationer og mangler), knyttet til samme åbningsdag som aftenens tal. Event,
  arrangør og lineup SKAL være forudfyldt, hvis aftenen er oprettet på forhånd (US-16).
- **FR-010**: Shift manageren SKAL kunne se, hvad der mangler, og afslutte aftenen. Ved afslutning
  gemmes, hvem der afsluttede, og hvornår (US-17).
- **FR-011**: Shift manageren SKAL kunne rette aftenens tal, så længe aftenen ikke er afsluttet.
  Resultatet SKAL opdateres med det samme (US-18). Efter afslutning kan kun manageren rette tal
  (antagelse Å-04).
- **FR-035**: For hver indtægtskilde SKAL shift manageren kunne registrere et beløb, markere
  kilden som lukket (tæller 0 kr.) eller markere tallet som manglende med en begrundelse (fx
  "kassen kunne ikke printe"). Et manglende tal kan tilføjes senere.
- **FR-036**: Shift manageren SKAL kunne registrere indebarens kasseopgørelse: kassedifference
  (kan være negativ), byttepenge ved start og kontant i alt. Kasseopgørelsen indgår ikke i
  indtægter eller resultat.

**Udgifter**

- **FR-012**: Bookeren SKAL kunne registrere og ændre artistudgifter (DJ-honorar, fly, hotel) på en
  åbningsdag, hver i sin kategori (US-20).
- **FR-013**: Manageren SKAL kunne registrere og rette udgifter i faste kategorier (fx personale og
  øvrige) på en åbningsdag, også efter at aftenen er afviklet (US-07).
- **FR-014**: Manageren SKAL kunne tilføje udgiftskategorier. En brugt kategori kan kun skjules for
  nye registreringer – ikke slettes (US-08).

**Validering og datakvalitet**

- **FR-015**: Systemet SKAL afvise negative beløb (undtagen kassedifference), tekst i
  beløbsfelter, beløb med mere end to decimaler (øre), negative tal og decimaltal i gæstetal og
  vise, hvad der skal rettes (NF-08).
- **FR-016**: Et tal, der ikke er registreret, SKAL vises som "mangler" – aldrig som 0.
- **FR-017**: Systemet SKAL kun gemme antal gæster – aldrig oplysninger om enkelte gæster.

**Resultat og overblik**

- **FR-018**: Systemet SKAL for hver åbningsdag beregne og vise side om side (US-01, NF-07):
  **dækningsbidrag** = indtægter i alt minus aftenens udgifter, og **fuldt resultat** =
  dækningsbidrag minus aftenens andel af månedens faste udgifter. Alle totaler SKAL beregnes af
  systemet – de kan ikke tastes.
- **FR-037**: Manageren SKAL kunne registrere faste udgifter pr. måned i kategorier (fx husleje).
  Systemet SKAL fordele månedens faste udgifter ligeligt på månedens åbningsdage, og andelene SKAL
  summe præcis til månedens faste udgifter. Er månedens faste udgifter ikke registreret, vises det
  fulde resultat som manglende.
- **FR-019**: Mangler der tal, SKAL resultatet markeres som foreløbigt med en liste over, hvad der
  mangler (US-01).
- **FR-020**: Systemet SKAL vise resultatet fordelt på hver indtægtskilde, hver udgiftskategori og
  andelen af faste udgifter, så posterne summer præcis til dækningsbidrag og fuldt resultat (US-02).
- **FR-021**: Systemet SKAL vise alle åbningsdage i en valgt periode med dato, ugedag, event,
  dækningsbidrag og fuldt resultat, markere tab tydeligt, vise periodens totaler og kunne filtreres
  på eventtype, arrangør og eventnavn (US-03).
- **FR-022**: Systemet SKAL vise barsalg (indebar, udebar, samlet) pr. aften og pr. betalende gæst
  og pr. gæst i alt, både for én aften og aften for aften i en periode (US-11).

**Søgning og sammenligning**

- **FR-023**: Brugere med adgang SKAL kunne søge i åbningsdage og night reports på dato, periode,
  arrangør, DJ og event, med nyeste først (US-21).
- **FR-024**: Systemet SKAL vise en aftens tal og night report samlet og tydeligt angive, hvis
  night reporten mangler (US-22).
- **FR-025**: Systemet SKAL vise nøgletal for en arrangør eller DJ på tværs af aftener: antal
  aftener, gennemsnitligt antal betalende gæster og gennemsnitlig omsætning fra entré og bar, og
  angive tydeligt, når nøgletallene bygger på én aften (US-23).
- **FR-026**: Systemet SKAL kunne sammenligne aftener side om side på samme ugedag i en periode og
  pr. arrangør med gæstetal, entré, barsalg og barsalg pr. gæst (US-24).
- **FR-027**: Manageren SKAL kunne sammenligne en ugedag i to perioder (før og efter en ændring)
  med antal aftener, gennemsnitligt gæstetal, gennemsnitlig omsætning fra entré og bar og gældende
  entrépris (US-04).
- **FR-028**: Ved alle sammenligninger SKAL aftener med særlige forhold kunne udelades (US-04,
  US-24, US-25).
- **FR-029**: Manageren SKAL kunne se tidligere sammenlignelige aftener (samme ugedag eller
  arrangør) med gæstetal, barsalg, personaleudgift og personaleudgift som andel af omsætningen
  (US-12).

**Sporbarhed**

- **FR-030**: Systemet SKAL gemme hvem der har registreret hvert tal og hvornår, og ved rettelser
  gammel og ny værdi. Historikken kan ikke ændres eller slettes af brugerne (NF-03).
- **FR-031**: Manageren SKAL kunne se historikken for en aften (US-06).

**Udvidet styring (Could)**

- **FR-032**: Manageren SKAL kunne sætte mål for gæstetal og resultat pr. ugedag. Aftener under
  målet markeres. Uden mål markeres intet (US-09).
- **FR-033**: Manageren SKAL kunne trække en måneds tal ud med én linje pr. åbningsdag (indtægter
  pr. kilde, udgifter pr. kategori, resultat) i et format, der kan åbnes i et regneark. Summen SKAL
  svare til månedens total (US-10).
- **FR-034**: Systemet SKAL vise barens resultat (barsalg minus barens udgifter), når barudgifter er
  registreret, og ellers angive, at udgifterne mangler (US-13).

### Rolleadgang

| Rolle | Kan se | Kan gøre |
| --- | --- | --- |
| Manager | Alt for alle aftener: indtægter, udgifter, faste udgifter, gæstetal, night reports, resultat og historik | Brugere og roller · udgifter, faste udgifter og kategorier · sammenligninger · mål · månedsudtræk |
| Shift manager | Den aften, der registreres, og hvad der mangler | Indtægter, gæstetal, kasseopgørelse og night report · rette før afslutning · afslutte aftenen · oprette aftenens åbningsdag, hvis den mangler (antagelse) |
| Booker | Night reports, gæstetal og indtægter for alle aftener samt artistudgifter | Oprette aftener · artistudgifter · søge og sammenligne · markere særlige forhold |

### Key Entities *(include if feature involves data)*

- **Åbningsdag (aften)**: En dato, hvor klubben har åbent. Ugedag, aldersgrænse (forslag ud fra
  ugedagen, kan ændres), entrépris, særlige forhold og status (planlagt/afsluttet). Har ét eller
  flere events, indtægter, kasseopgørelse, udgifter, gæstetal og én night report.
- **Event**: Navn/koncept, genre og type (fx klubaften, early event, koncert), med arrangør og
  lineup. Flere events på samme dato deler åbningsdagens tal.
- **Arrangør (event crew)**: Ekstern gruppe, der står for aftener. Genbruges på tværs af aftener.
- **DJ**: Kunstner (lokal eller international), der indgår i lineups på tværs af aftener.
- **Indtægt**: Beløb i kroner og øre pr. indtægtskilde (entré, indebar, udebar, garderobe) for én
  åbningsdag, med status registreret, lukket (0 kr.) eller mangler (med begrundelse).
- **Kasseopgørelse**: Indebarens kassedifference (kan være negativ), byttepenge ved start og
  kontant i alt for én åbningsdag. Indgår ikke i resultatet.
- **Udgift**: Beløb i en udgiftskategori for én åbningsdag, med hvem der registrerede den.
- **Udgiftskategori**: DJ-honorar, fly, hotel, personale, øvrige og kategorier tilføjet af
  manageren. Kan skjules, men ikke slettes, når den er brugt.
- **Fast udgift**: Beløb pr. måned og kategori (fx husleje), registreret af manageren. Fordeles
  ligeligt på månedens åbningsdage.
- **Gæstetal**: Antal pr. kategori (betalende, gæsteliste, bakkemønt, ledsagere) for én
  åbningsdag. Ingen oplysninger om enkelte gæster.
- **Night report**: Stemning, aftenens forløb, problemer og skader, noter til opfølgning samt
  event, arrangør og lineup for én åbningsdag.
- **Bruger**: Person med én rolle og status (aktiv/deaktiveret).
- **Historikpost**: Hvem registrerede eller rettede hvilket tal hvornår, med gammel og ny værdi.
- **Mål (Could)**: Mål for gæstetal og resultat pr. ugedag.

**Beregnede tal:** dækningsbidrag (indtægter minus aftenens udgifter), andel af faste udgifter
(månedens faste udgifter delt ligeligt på månedens åbningsdage), fuldt resultat (dækningsbidrag
minus andel af faste udgifter), barsalg pr. gæst og omsætning pr. gæst
(pr. betalende gæst og pr. gæst i alt), personaleudgift som andel af omsætning, gennemsnit pr.
ugedag, arrangør, DJ og periode samt summer pr. periode.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Manageren kan se en åbningsdags resultat samme nat, som aftenen er registreret –
  ikke først når månedsregnskabet er færdigt.
- **SC-002**: En shift manager kan registrere en hel aften (indtægter, gæstetal og night report) på
  højst 10 minutter i en brugertest med en realistisk testaften (NF-04).
- **SC-003**: Manageren ser en åbningsdags resultat på under 2 sekunder efter at have valgt dagen,
  målt 10 gange med et års testdata (ca. 156 åbningsdage) (NF-05).
- **SC-004**: En ny bruger løser sin rolles hovedopgave uden hjælp efter højst 10 minutters
  introduktion – 3 af 3 testpersoner, én pr. rolle (NF-06).
- **SC-005**: Kontrolberegning på mindst 10 testaftener med kendte tal giver 0 kr. i afvigelse
  mellem vist og beregnet resultat (NF-07).
- **SC-006**: 100 % af de ugyldige testværdier og dobbeltregistreringer bliver afvist (NF-08).
- **SC-007**: Test af alle funktioner uden login og for hver af de tre roller giver 0 tilfælde,
  hvor data vises eller ændres uden for rollens adgang (NF-01, NF-02).
- **SC-008**: 100 % af registreringerne og rettelserne i testen står i historikken med bruger og
  tidspunkt (NF-03).
- **SC-009**: Gemte tal findes stadig efter genstart, og gendannelse fra backup er afprøvet mindst
  én gang før idriftsættelse (NF-09).
- **SC-010**: Ved idriftsættelse er alle acceptkriterier for P1-forløbene testet og bestået, der er
  0 åbne fejl, og en sikkerhedsgennemgang efter en anerkendt tjekliste har 0 åbne fund (NF-10,
  NF-11).
- **SC-011**: Bookeren finder alle tidligere aftener med en given arrangør i én søgning, uden at
  åbne en mappe eller mail.

## Assumptions

Åbne spørgsmål til Natklubben står med Å-nummer. Indtil de er afklaret, gælder antagelsen. Den
skal bekræftes, før den pågældende del betragtes som færdig.

- **Å-01 Hvem registrerer hvad:** Rollefordelingen følger systemkravets forslag: shift manager
  (indtægter, gæstetal, night report), booker (artistudgifter), manager (øvrige udgifter).
- **Å-02 Entréindtægt:** Entré registreres sammen med de øvrige indtægter ved lukning.
- **Å-03 Tidspunkt:** Indtægter og gæstetal kendes ved lukning. Udgifter kan komme senere, og
  resultatet er foreløbigt, indtil alle tal er registreret.
- **Å-04 Rettelser efter afslutning:** Kun manageren kan rette tal på en afsluttet aften, og
  rettelsen står i historikken.
- **Å-05 Registreringssted:** Shift manageren registrerer på en telefon, tablet eller computer
  med internetforbindelse.
- **Å-06 Gæstekategorier:** Alle fire kategorier registreres hver for sig. Nøgletal vises både pr.
  betalende gæst og pr. gæst i alt. Dagens night reports indeholder ingen gæstetal, så kilden til
  tallet (fx dørens optælling) skal afklares med Natklubben.
- **Å-07 Resultatbegreb:** Afklaret (se Clarifications): dækningsbidrag og fuldt resultat vises
  side om side. Faste udgifter fordeles ligeligt på månedens åbningsdage. Hvilke udgifter der er
  faste, bekræftes med Natklubben.
- **Å-08 Udgifter over flere aftener:** Fordeles ligeligt på de berørte aftener.
- **Å-09 Moms:** Alle beløb registreres i kroner og øre inkl. moms, som på kassens udskrift.
  Ændres det, skal det gælde ens for alle beløb.
- **Å-10 Indtægtskilder:** Kun entré, indebar, udebar og garderobe.
- **Å-11 Entrépris:** Én entrépris pr. aften.
- **Å-12 Bookerens adgang:** Bookeren ser indtægter, gæstetal, night reports og artistudgifter,
  men ikke personaleudgifter eller resultat.
- **Å-13 Personoplysninger i night report:** Feltet om problemer og skader må ikke indeholde navne
  eller andre oplysninger, der identificerer personer. Det står ved feltet.
- **Å-14 Ekstra events:** Én åbningsdag pr. dato. Et early event eller en koncert samme dato
  registreres som et ekstra event på åbningsdagen og deler dens tal, sådan som night reports gør i
  dag.
- **Å-15 Stemning:** Fast skala 1–5 med en valgfri kommentar.
- **Å-16 Historik:** Tidligere night reports og regnearkstal flyttes ikke ind i første version.
  Søgning og sammenligning bygger på aftener registreret i systemet.
- **Å-17 og Å-19:** Behovene for manager og shift manager bygger på interviewet med bookeren og
  valideres med Natklubben.
- **Å-18 Eksisterende systemer:** Ingen automatisk hentning af data fra kasse, betalingsterminaler,
  bank eller regnskab i første version.
- **Oprettelse af åbningsdag (clarify Q2, ikke besvaret):** Findes aftenen ikke, kan shift
  manageren oprette den for driftsdatoen eller tidligere ved registreringen. Bookeren opretter
  stadig kommende aftener med alle detaljer (US-19).

**Afgrænsning – systemet skal ikke:** have ejerne som brugere · sælge billetter eller tage imod
betaling · fungere som kasseapparat · lave markedsføring · håndtere bookingaftaler og kontrakter ·
planlægge vagter eller beregne løn · erstatte bogføring eller månedsregnskab · hente tal automatisk
fra andre systemer · styre lager · registrere oplysninger om enkelte gæster · lave budgetter eller
prognoser.
