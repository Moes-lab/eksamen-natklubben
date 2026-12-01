# Eksamensopgave, 3. semester ITAR E26

I skal finde en organisation, der har et problem, som I kan løse med de værktøjer og metoder, I har lært på 3. semester. Organisationen kan være stor eller lille, og den kan være offentlig, privat eller en forening. Det vigtigste er, at I kan få adgang til de informationer, I skal bruge hos organisationen.

## Problemet

I skal hjælpe organisationen til at udvikle sig hen mod at blive mere datadrevet og effektiv gennem digitale løsninger. Fokus er på interne processer, der kan integreres med eventuelle kundevendte systemer.

## Målgruppe

IT-løsningerne er først og fremmest til internt brug. I skal tilgodese mindst to forskellige målgrupper i jeres løsning, f.eks. ledelsen og medarbejderne eller 2 forskellige grupper af medarbejdere.

## Rapport

Omfang er maksimalt 30 normalsider (2400 anslag) ekskl. forside, indholdsfortegnelse, litteraturliste, referencer og bilag.

### Rapporten skal indeholde

- **Forside** med titel, navn og fødselsdato, holdbetegnelse og dato, link til GitHub repository
- **Indledning**
- **Problemformulering**
- **Metodeafsnit**
  I metodeafsnittet beskriver I kort de metoder, I har anvendt i jeres analyse og udarbejdelse af løsning. I skal redegøre for valg af metode, og hvad I forventer at få ud af at anvende den. I skal desuden redegøre for sammenhængen med andre metoder, I bruger. Metodeafsnittet er en slags mini-udgave af rapporten og redegør for den røde tråd mellem afsnittene. Det er også her, I redegør for jeres anvendelse af AI som værktøj til rapportskrivning og udarbejdelse af modeller og analyser (hvis I har brugt det).
- **Hovedafsnit**
  Hovedafsnittet skal dokumentere, hvordan I har arbejdet med kravene fra de forskellige fag. Husk at redegøre, analysere, vurdere og anvise løsninger i de enkelte afsnit. Husk også delkonklusioner og den røde tråd mellem fagområderne.
  Husk at indsætte modeller, eksempler og illustrationer i rapporten, hvor det er væsentligt for et godt læseflow og forståelsen. Modeller, der ikke er centrale, kan lægges i bilag. Alle illustrationer nummereres fortløbende og forsynes med billedtekst.
  Når I anvender teori, metode eller modeller, skal I referere til relevant litteratur eller andre kilder som f.eks. artikler eller hjemmesider. Se mere under "litteraturliste".
  > **Vigtigt:** Se krav til projektet under "Krav til de enkelte fagområder"
- **Konklusion**
- **Litteraturliste**
  Litteraturlisten indeholder alle kilder, der er refereres til i opgaven. Alle kilder i opgaven refereres efter Harvard referencestandard. Dette betyder, at henvisninger i rapporten laves i parentesform og ikke i form af fodnoter.
- **Bilag** (f.eks. jeres løsninger). Skriftlige bilag skal afleveres som en del af rapporten i PDF-format og nummereres fortløbende, evt. i en separat mappe i Wiseflow. Det er ikke tilladt at linke til f.eks. Google Docs. I kan tage et screenshot af større modeller og linke til en originalplacering, f.eks. i Figma eller Tableau. Husk at gøre eksterne systemer umiddelbart tilgængelige for bedømmere.

---

## Krav til de enkelte fagområder

### Forretningsdesign og analytics

I skal inddrage teori, metode eller modeller fra mindst to ud af tre af de emneområder, vi har beskæftiget os med i faget. I skal begrunde jeres valg i metodeafsnittet i starten af rapporten.

**Emneområder, Forretningsdesign og analytics:**

1. Forretningsudvikling og innovation
2. Forretningsprocesser og optimering
3. Forretningsanalyse

**Eksempler på, hvordan I kan inddrage de overordnede emner:**

- Kortlæg virksomhedens nuværende forretningsmodel og udarbejd et forslag til en fremtidig forretningsmodel på baggrund af en grundig analyse, hvor I inddrager SWOT/TOWS og omverdensanalyse. *(Emneområde 1)*
- Kortlæg de nuværende forretningsprocesser vha. SIPOC og BPMN og udarbejd løsningsforslag til fremtidige IT-understøttede processer under hensyntagen til digital modenhed og capabilities. Jeres løsningsforslag skal bygge på en analyse, f.eks. af waste. *(Emneområde 2)*
- Udarbejd et dashboard i Tableau, der understøtter afdelinger i organisationen i at blive mere datadrevne. Redegør for jeres valg af data og opstil en løsningsmodel for, hvordan data kunne hentes ind i systemet. Udarbejd også et dashboard, der giver jeres målgruppe et hurtigt overblik over de vigtigste data. *(Emneområde 3)*

Husk den røde tråd mellem dette fagområde og de andre fagområder.

**Materiale tilgængeligt på Itslearning:** Oversigt over metoder og teorier på faget

### Systemudvikling

I skal udarbejde en brugerrejse for brugerne i den organisation, som I arbejder med. Find en primær problemstilling og kortlæg touchpoints. Analyser "pains" og kom med forbedringsmuligheder. I kan bruge hjemmesider, interviews og andre dataindsamlingsmetoder til underbygge jeres analyse og forslag.

I skal bruge GitHub spec kit (<https://github.com/github/spec-kit>) til at udvikle jeres applikation til "Softwarearkitektur" og "IT-infrastruktur". Gennemgå constitution, specify, plan, tasks, implement og converge med brug af AI. Husk at opdatere ændringer på alle niveauerne, hvis I ændrer krav, kode eller andet relevant.

Aflever brugerrejsen som en del af rapporten (evt. figurer i bilag). GitHub spec kit-filerne skal afleveres sammen med koden, fra de andre fag, på GitHub.

### Softwarearkitektur og IT-infrastruktur

I skal udvikle en applikation, der løser det problem, den virksomhed/organisation I har valgt at samarbejde med, har.

I skal lave en analyse af virksomhedens nuværende arkitektur (afgrænset til de dele I kommer i berøring med). Her skal I have specielt fokus på virksomhedens nuværende arkitekturbeslutninger (*decisions*), grænseflader (*boundaries*) og konventioner (*conventions*).

Som udgangspunkt forventes det, at I opbygger jeres applikation ud fra en 3-lags arkitektur. Det forventes også, at I arbejder med grænseflader mellem jeres systemer og eventuelt virksomhedens nuværende systemer, i form af REST API'er. De brugte API'er skal være dokumenteret.

Dog er det tilladt, at jeres applikation følger en anden arkitektur og har andre grænseflader, også andre end det, vi har arbejdet med i dette semester. I skal i givet fald begrunde, hvorfor I har valgt en anden tilgang.

Da det er en relativt nem opgave at udvikle en prototype, forventes det, at jeres applikation er **klar til produktion**. Altså at den er klar til, at brugerne kan tage den i brug, uden at de oplever gener, fejl ved produktet eller har sikkerhedshuller. I skal kunne dokumentere, at dette er tilfældet.

Hvis jeres applikation gør brug af en database, skal jeres valg af type være begrundet.

De prompts, I bruger igennem projektets udvikling, er vigtige for, at vi forstår, hvad jeres intention har været. I skal derfor inkludere et beskrivende udvalg af de væsentligste prompts i rapporten.

Jeres kildekode skal ligge på GitHub, og jeres applikation skal kunne bygges og køres ved hjælp af Docker og Docker Compose.

---

## Plan

I kan inde i planer på Itslearning se, hvem der er tilgængelige på hvilke dage i projektet. Obligatorisk gruppevejledning vil fremgå af planerne.

## Aflevering

I skal aflevere i Wiseflow **d. 16/12 kl. 12**.

Rapport på max. 30 sider + bilag.
