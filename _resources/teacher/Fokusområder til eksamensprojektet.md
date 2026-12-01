# Fokusområder til eksamensprojektet (Softwarearkitektur og IT-infrastruktur)

Her er 10 fokusområder, som I løbende kan arbejde med, mens I laver eksamensprojektet. Brug dem som tjekliste i projektperioden, når I skriver rapporten, og når I forbereder jer til den mundtlige eksamen.

Til eksamen kan I bruge dem som afsæt for, hvad I vil fortælle. I kan også blive spurgt om dem af mig (Claus).

De er ordnet, så de går fra virksomhedens nuværende arkitektur og helheden i jeres løsning, ned i de enkelte dele og så tilbage til sammenhængen.

1. **Virksomhedens nuværende arkitektur:** Hvilke arkitekturbeslutninger (*decisions*), grænseflader (*boundaries*) og konventioner (*conventions*) har virksomheden i dag, i de dele af deres systemer I kommer i berøring med? Hvordan har I fundet ud af det (interviews, dokumentation, kode, jeres agent), og hvordan har I tjekket, at det passer? Hvilke af deres beslutninger har I været nødt til at rette jer efter?

2. **Kvalitetsattributter og "klar til produktion":** Hvad er vigtigst for organisationen og jeres brugere: at systemet er hurtigt, sikkert, altid kører, eller let at ændre? Vælg de to-tre vigtigste, og forklar, hvad I har valgt fra. Giv et konkret eksempel, der kan måles, fx "en medarbejder kan finde en booking på under 2 sekunder". Løsningen skal være klar til produktion: Hvordan viser I, at brugerne kan tage den i brug uden fejl eller sikkerhedshuller?

3. **Arkitekturdiagrammet og et request:** Gennemgå jeres arkitekturdiagram. Hvilke komponenter består systemet af, både jeres egne og virksomhedens, og hvordan kommunikerer de? Følg derefter én typisk handling fra en af jeres målgrupper trin for trin, fra klikket i browseren til data er gemt, og svaret er tilbage hos brugeren.

4. **Valg af arkitektur:** Har I bygget en 3-lags arkitektur eller noget andet? Hvilket ansvar har hvert lag, hvor i koden går grænserne, og overholder I reglen om, at afhængigheder kun peger nedad? Hvis I har valgt en anden arkitektur, hvad er begrundelsen, og hvad har I vundet og tabt ved det valg?

5. **Integration med virksomhedens systemer:** Hvor går grænsen mellem jeres system og virksomhedens eksisterende systemer? Hvordan udveksler I data med dem (REST API, filer, database, andet), og hvem ejer hvilke data? Hvis virksomheden skifter et af deres systemer ud, hvilke dele af jeres løsning skulle så ændres, og hvilke ville være uberørte?

6. **REST-design og API-kontrakten:** Forklar jeres valg af ressourcer, URL-struktur, HTTP-metoder og statuskoder ud fra et konkret endpoint. Hvem er "kunderne" til jeres API, og hvordan er det dokumenteret (fx OpenAPI og Swagger UI)? Hvordan sikrer I, at dokumentationen og den faktiske implementering stemmer overens, og hvordan vil I håndtere en ændring, der er breaking for en klient (versionering)?

7. **Data og valg af database:** Hvilken type database har I valgt (relationel, dokument, vektor, andet), og hvorfor passer den til jeres data og jeres brug af dem? Hvad er jeres source of truth, hvis data ligger flere steder? Hvad sker der med data, når containerne lukkes ned, og hvordan ville I tage backup eller gendanne dem?

8. **Infrastruktur, Docker og netværk:** Hvilke containere består systemet af, og hvad sker der, når man kører `docker compose up`? Hvordan finder containerne hinanden, hvilke porte er åbne udadtil, og hvordan håndterer I opstartsrækkefølge? Netværket er upålideligt: Hvad oplever brugeren, hvis databasen eller et af virksomhedens systemer ikke svarer? Og hvor skal løsningen køre i drift, on-prem eller i skyen, og hvorfor?

9. **Sikkerhed og secrets:** Hvor ligger jeres secrets (passwords, API-nøgler, tokens), og hvem kan læse dem, både i koden, i git-historikken og i compose-filen? Hvordan skelner I mellem autentificering og autorisation (`401` vs. `403`), og har jeres to målgrupper forskellige rettigheder? Hvad gør I, hvis en secret bliver lækket?

10. **AI, prompts og ejerskab:** Hvordan hænger jeres spec-kit-filer (constitution, spec, plan, tasks) sammen med de arkitekturbeslutninger, I har truffet? Udvælg de prompts, der bedst viser jeres intention, og forklar hvorfor netop de er med i rapporten. Udpeg en arkitekturbeslutning, som AI'en foreslog, og som I enten ændrede eller valgte at beholde: Hvad var begrundelsen, hvordan tjekkede I, at agenten havde ret, og hvad er den største svaghed i jeres arkitektur i dag?
