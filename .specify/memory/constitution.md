<!--
Sync Impact Report
- Version change: (uudfyldt skabelon) → 1.0.0
- Modified principles: alle fem pladsholdere erstattet; en sjette tilføjet
  - [PRINCIPLE_1_NAME] → I. Problemet styrer løsningen
  - [PRINCIPLE_2_NAME] → II. 3-lagsarkitektur og dokumenteret REST API
  - [PRINCIPLE_3_NAME] → III. Korrekte og sporbare tal (ufravigelig)
  - [PRINCIPLE_4_NAME] → IV. Sikkerhed og rollebaseret adgang
  - [PRINCIPLE_5_NAME] → V. Klar til produktion
  - (ny) → VI. Enkelhed og brugervenlighed
- Added sections: Tekniske rammer og afgrænsning; Arbejdsgang og kvalitetsporte
- Removed sections: ingen
- Templates: plan/spec/tasks-skabeloner læser forfatningen ved kørsel og er ikke ændret
- Follow-up TODOs: ingen pladsholdere udskudt
-->

# Natklubben Resultatsystem Constitution

## Core Principles

### I. Problemet styrer løsningen

- Hver funktion SKAL kunne spores til mindst én user story (US-xx) og én pain (1–5) i
  `_resources/team/systemkrav.md`. Funktioner uden sporbarhed bygges ikke.
- Afgrænsningen i systemkrav afsnit 6 (Won't) SKAL overholdes. Fx må systemet ikke blive
  kasseapparat, bookingsystem, vagtplan eller bogføring.
- Must-stories SKAL være færdige, før arbejde på Should- og Could-stories begynder.
- Uafklarede punkter (Å-numre) SKAL markeres som `[NEEDS CLARIFICATION]` i specifikationen og
  må ikke erstattes af gæt uden at antagelsen er skrevet ned.

**Begrundelse:** Projektet skal løse Natklubbens datagab og vise overskud/tab pr. åbningsdag.
Sporbarhed holder den røde tråd mellem analyse (SIPOC, BPMN, brugerrejse) og applikation.

### II. 3-lagsarkitektur og dokumenteret REST API

- Applikationen SKAL bygges i tre lag: præsentation, forretningslogik og data. Afhængigheder
  SKAL kun pege nedad. Præsentationslaget må ikke tilgå databasen direkte.
- Forretningsregler (fx resultatberegning og validering) SKAL ligge i forretningslaget, ikke i
  brugerfladen eller i databasen.
- Kommunikation mellem frontend og backend SKAL ske via et REST API med ressourcebaserede URL'er,
  korrekte HTTP-metoder og statuskoder.
- API'et SKAL være dokumenteret med OpenAPI, og dokumentationen SKAL svare til den faktiske
  implementering. Breaking changes SKAL versioneres.
- Afvigelse fra 3-lagsarkitektur eller REST SKAL begrundes skriftligt i planen.

**Begrundelse:** Eksamenskravet forventer 3-lagsarkitektur og dokumenterede REST API'er. Klare
grænser gør løsningen testbar og gør det let at forklare et request trin for trin.

### III. Korrekte og sporbare tal (ufravigelig)

- Resultatet for en aften SKAL være præcis indtægter i alt minus udgifter i alt (0 kr. afvigelse).
- Beløb SKAL lagres som heltal (øre) eller decimaltype – aldrig som flydende tal.
- Et tal, der ikke er registreret, SKAL vises som "mangler" – aldrig som 0.
- Ugyldige værdier SKAL afvises på serveren: negative beløb, tekst i beløbsfelter, decimaltal i
  gæstetal og dobbeltregistrering af samme aftens indtægter.
- Hver registrering og rettelse SKAL gemmes med bruger, tidspunkt samt gammel og ny værdi.
  Historik må ikke kunne slettes eller ændres af brugerne.
- En udgiftskategori, der er brugt, må ikke slettes – kun skjules.
- Systemet må kun gemme antal gæster – aldrig oplysninger om enkelte gæster.

**Begrundelse:** Systemets formål er tal, ledelsen kan træffe beslutninger på. Forkerte eller
usporbare tal ødelægger tilliden og genskaber pain 2 (uklar registrering).

### IV. Sikkerhed og rollebaseret adgang

- Alle sider, data og endpoints SKAL kræve login (undtagen selve login).
- Adgang SKAL følge rolletabellen i systemkrav afsnit 2 (manager, shift manager, booker) efter
  princippet om mindst mulig adgang. Rettigheder SKAL håndhæves i backend, ikke kun i brugerfladen.
- API'et SKAL skelne mellem `401` (ikke logget ind) og `403` (logget ind, men ingen adgang).
- Passwords SKAL gemmes som hash med en anerkendt algoritme (fx bcrypt eller Argon2).
- Secrets (passwords, nøgler, tokens) må aldrig ligge i koden, i git-historikken eller i
  `docker-compose.yml`. De SKAL indlæses fra miljøvariabler eller en `.env`-fil, der er git-ignoreret,
  og en `.env.example` uden rigtige værdier SKAL findes.
- Før idriftsættelse SKAL en gennemgang efter OWASP Top 10 have 0 åbne fund.

**Begrundelse:** Systemet samler klubbens økonomi, honorarer og personaleudgifter. Sikkerhed er
en af de tre valgte kvalitetsattributter (NF-01 til NF-03, NF-11).

### V. Klar til produktion

- Applikationen SKAL kunne bygges og startes med `docker compose up` på en ren maskine.
- Data SKAL ligge i navngivne volumes og overleve genstart af containere. Backup og gendannelse
  SKAL være afprøvet mindst én gang før aflevering.
- Hvert acceptkriterie for Must-stories SKAL dækkes af mindst én automatiseret test, og alle
  tests SKAL bestå før merge til `main`.
- Valideringsregler, resultatberegning og rolleadgang SKAL have tests, der også dækker fejltilfælde.
- Brugeren SKAL se en forståelig fejlbesked, hvis databasen ikke svarer – aldrig en stacktrace.
- Ved aflevering SKAL der være 0 kendte åbne fejl, og testresultater SKAL gemmes som dokumentation.

**Begrundelse:** Eksamenskravet er en applikation, der er klar til produktion, og det skal kunne
dokumenteres (NF-09 til NF-11).

### VI. Enkelhed og brugervenlighed

- Løsningen SKAL vælge den enkleste løsning, der opfylder kravene (YAGNI). Ny teknologi,
  komponenter eller lag SKAL begrundes i planen.
- Datamængden er lille (ca. 156 aftener om året, få brugere). Der må ikke bygges til skalering,
  caching eller høj tilgængelighed ud over NF-05.
- En shift manager SKAL kunne registrere en hel aften på højst 10 minutter (NF-04), og manageren
  SKAL kunne se en aftens resultat på under 2 sekunder (NF-05).
- Brugerfladen SKAL være på dansk og bruge begreberne fra systemkrav afsnit 5.3.

**Begrundelse:** Registreringen sker om natten efter en lang vagt. Er den besværlig, bliver tallene
ikke registreret. Et lille system er også lettere at gøre fejlfrit og forklare til eksamen.

## Tekniske rammer og afgrænsning

- **Kravgrundlag:** `_resources/team/systemkrav.md` er kilden til user stories, ikke-funktionelle
  krav, dataregler og afgrænsning. Ændres krav dér, SKAL spec, plan og tasks opdateres.
- **Teknologi:** Sprog, frameworks og database vælges i `/speckit.plan`. Valg af databasetype
  SKAL begrundes ud fra data og brug.
- **Drift:** Alle tjenester (frontend, backend, database) SKAL køre som containere i én
  Docker Compose-opsætning. Kun nødvendige porte må være åbne udadtil.
- **Dataregler:** En aften registreres på den dato, den starter. Alle beløb registreres i kroner.
  Moms følger afklaringen af Å-09.
- **Integration:** Første version henter ikke data automatisk fra kasse, betalingsterminaler,
  bank eller regnskab. Grænser til Natklubbens eksisterende systemer SKAL beskrives, så en senere
  integration kun berører et afgrænset lag.
- **Anonymitet:** Klubben kaldes Natklubben, og personer omtales kun med deres rolle – også i
  kode, testdata, eksempler og dokumentation.

## Arbejdsgang og kvalitetsporte

- **Spec Kit-forløb:** constitution → specify → clarify → plan → tasks → implement → converge.
  Ændres krav, kode eller arkitektur, SKAL alle berørte niveauer opdateres.
- **Constitution Check:** Hver plan SKAL tjekkes mod principperne I–VI før design og igen efter.
  Overtrædelser SKAL begrundes i planens tabel over kompleksitet, ellers ændres planen.
- **Git:** Arbejde sker på feature-branches og merges til `main` via pull request. Mindst ét andet
  gruppemedlem BØR gennemgå en pull request før merge. Tests SKAL bestå før merge.
- **AI og prompts:** De vigtigste prompts og de arkitekturbeslutninger, AI foreslog, SKAL gemmes
  løbende, så de kan bruges i rapportens metodeafsnit. AI-genereret kode SKAL gennemgås og
  forstås af gruppen, før den merges.
- **Modeller:** BPMN-modeller må ikke indeholde Lean-farvekodning (VA/NVA/NNVA).

## Governance

- Forfatningen går forud for alle andre arbejdsvaner i projektet. Ved konflikt gælder forfatningen.
- Ændringer SKAL foreslås via pull request med begrundelse og en opdateret Sync Impact Report og
  SKAL godkendes af gruppen, før de merges.
- Versionering følger semantisk versionering: MAJOR ved fjernede eller omdefinerede principper,
  MINOR ved nye principper eller sektioner eller væsentligt udvidet vejledning, PATCH ved
  præciseringer og sproglige rettelser.
- Overholdelse tjekkes i hver plan (Constitution Check), i `/speckit.analyze` og ved review af
  pull requests. Kompleksitet ud over principperne SKAL begrundes skriftligt.
- I dette dokument betyder SKAL det samme som MUST, og BØR det samme som SHOULD.

**Version**: 1.0.0 | **Ratified**: 2026-12-07 | **Last Amended**: 2026-12-07
