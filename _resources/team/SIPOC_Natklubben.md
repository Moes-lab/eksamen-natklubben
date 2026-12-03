---
title: "SIPOC - Natklubben"
process: "Fra booking til aftenens opgørelse"
subtitle: "Valg af dato, genre og DJs -> afviklet klubaften, night report og Excel-tal til ejerne"
context: "Natklubben (dæknavn), Kødbyen, København"
version: "1.0"
status: "Gældende AS-IS analyse med TO-BE forbedringspunkter"
source_image: "SIPOC.png (Figma-eksport af SIPOC-diagrammet)"
methodology: "Lean SIPOC + værdistrømsanalyse (Value Added / Non-Value Added / Necessary Non-Value Added), vurderet ud fra gæstens oplevelse"
grundlag: "Bookerinterviewet (25.11.2026), projektets BMC og omverdensanalyse samt 5 Whys"
---

# SIPOC-analyse: Fra booking til aftenens opgørelse

> **Kilde:** Digitaliseret ud fra gruppens Figma SIPOC-diagram (`SIPOC.png`).  
> **Overordnet procesflow:** Valg af dato, genre og DJs $\rightarrow$ afviklet klubaften $\rightarrow$ night report og Excel-tal til ejerne.  
> **Anonymitet:** Klubben omtales som **Natklubben**, og personer omtales med deres rolle (bookeren, manageren, shift manageren), aldrig med navn.  
> **Symbolforklaring:**
> - 🟩 **VA (Value Added):** Aktivitet, gæsten oplever direkte værdi af.
> - 🟥 **NVA (Non-Value Added):** Rent spild, som bør elimineres.
> - 🟨 **NNVA (Necessary Non-Value Added):** Nødvendigt støttearbejde i det nuværende setup, som gæsten ikke ser.
> - ⭐ **Løsningsfokus:** Indsatsområde, hvor den digitale løsning (overblik over tab og overskud pr. åbningsdag) skal hjælpe. Trinene er udledt af diagrammets boks "Datagab · trin 10–12".

---

## 1. Kompakt SIPOC-matrix (hurtigt overblik)

| ID | Suppliers (Leverandører) | Inputs | Process (Faser & nøgletrin) | Outputs | Customers (Kunder/Modtagere) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **S1 / I1** | **Booker og arrangører** | **Booking:** Dato, genre, lineup og honorar. Ved internationale bookinger også kontrakt, fly og hotel | **Fase 1: Booking**<br>• Vælg dato, genre og DJs<br>• Kontakt lokale DJs / agenter<br>• Bekræft booking og honorar | **Til gæsterne:**<br>Offentligt program og en klubaften med DJ, dansegulv, bar og garderobe | **Gæster**<br>*(vælger aften ud fra programmet og kommer for musik, lyd og fællesskab i trygge rammer)* |
| **S2 / I2** | **DJs og agenter** | **Annoncering:** Månedsprogram, billeder og DJ-beskrivelser | **Fase 2: Markedsføring**<br>• Saml billeder og DJ-beskrivelser 🟥<br>• Udgiv månedsprogram + Resident Advisor<br>• Instagram-stories i eventugen | **Aftenens tal:**<br>Betalende gæster samt salg fra entré, bar og garderobe | **Bookeren**<br>*(bruger tidligere night reports til at planlægge program og vurdere arrangører)* |
| **S3 / I3** | **Drikkevareleverandører** | **Klubaften:** Drikkevarer, personale, lys og lyd. Entrépris, gæsteliste og bakkemønt. Torsdag 18+, fredag og lørdag 21+ | **Fase 3: Afvikling af aftenen**<br>• Modtag DJ og gennemgå pult/udstyr<br>• Modtag gæster, betjen bar og garderobe<br>• DJ spiller, lys og lyd tilpasses | **Night report:**<br>Dato, event, lineup og noter om stemning, problemer og skader | **Manageren**<br>*(følger barsalget og planlægger bemandingen)* |
| **S4 / I4** | **Gæster** | Betaler entré eller bruger gæsteliste og bakkemønt | **Fase 4: Opgørelse**<br>• Optælling og observationer ⭐<br>• Night report på mail ⭐<br>• Bar- og garderobetal i Excel ⭐ | **Excel til ejerne:**<br>Tal fra indebar, udebar og garderobe | **Ejerne**<br>*(bruger Excel-tallene i månedsregnskabet)* |
| **S5 / I5** | **Aftenholdet** | **Opgørelse:** Tal fra entré, bar og garderobe samt noter fra aftenen. Shift manageren samler tal og observationer | *(Samme proces)* | **Spild-output:** se afsnit 4.2 | — |

---

## 2. Detaljeret komponentanalyse

### 2.1 Suppliers (Leverandører)
- **`SUP-01` Booker og arrangører:** Sammensætter aftenens program inden for forskellige genrer. Bookeren står også for sociale medier samt lys og lyd på aftenen. Eksterne arrangører (event crews) kan stå for enkelte aftener.
- **`SUP-02` DJs og agenter:** Leverer musikken, bookingvilkår og pressemateriale (billeder, beskrivelser). Internationale DJs bookes via agenter, lokale DJs kontaktes direkte.
- **`SUP-03` Drikkevareleverandører:** Leverer varer til barerne (indebar og udebar).
- **`SUP-04` Gæster:** Betaler entré eller kommer ind via gæsteliste og bakkemønt (gratis entré +1 til stamgæster). Gæsterne er både leverandør (betaling, fremmøde) og kunde.
- **`SUP-05` Aftenholdet:** Dør, bar og garderobe leverer tal fra aftenen. Shift manageren samler tal og observationer og sender dem videre.

---

### 2.2 Inputs (Procesinput)
- **`INP-01` Booking:**  
  *Format:* Mail, telefon, skriftlig garanti (lokale) eller kontrakt (internationale).  
  *Indhold:* Dato, genre, lineup og honorar. Ved internationale bookinger også kontrakt, fly, hotel og halvt honorar på forhånd.
- **`INP-02` Annoncering:**  
  *Format:* Billeder og tekster fra DJs/agenter, månedsplan, opslag på Resident Advisor og Instagram.  
  *Indhold:* Månedsprogram, billeder og DJ-beskrivelser. DJ'ernes egne beskrivelser er ofte ubrugelige, og press kits mangler tit.
- **`INP-03` Klubaften:**  
  *Format:* Fysiske ressourcer og regler for aftenen.  
  *Indhold:* Drikkevarer, personale, lys og lyd, entrépris, gæsteliste og bakkemønt. Aldersgrænse: torsdag 18+, fredag og lørdag 21+.
- **`INP-04` Opgørelse:**  
  *Format:* Kassetal, optælling ved lukning og aftenholdets noter.  
  *Indhold:* Tal fra entré, bar og garderobe samt noter om stemning, problemer og skader.

---

### 2.3 Process (Detaljeret procesgennemgang)

Processen er opdelt i fire kronologiske faser, som svarer til de fire rækker i diagrammet.

#### **Fase 1: Booking**
Planlægning af aftenen og aftaler med DJs.

| Trin-ID | Trin-navn | Lean-type | Løsningsfokus (⭐) | Udførende aktør | Beskrivelse & udfordring |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `PROC-01` | **Vælg dato, genre og DJs til aftenens publikum** | 🟩 Value Added | Nej | Bookeren | Kernen i gæstens oplevelse: den rigtige musik til det rigtige publikum. Ifølge bookeren giver gode DJs bedre tal end hypede navne. |
| `PROC-02` | **Kontakt lokale DJs eller internationale agenter** | 🟨 Necessary Non-Value Added | Nej | Bookeren | Nødvendigt koordineringsarbejde. Lokale DJs kontaktes direkte, internationale via agenter. |
| `PROC-03` | **Bekræft bookingen og aftal honorar** | 🟨 Necessary Non-Value Added | Nej | Bookeren | Lokale bookinger bekræftes med en skriftlig garanti. Internationale kræver kontrakt, halvt honorar på forhånd, fly og hotel. |

#### **Fase 2: Markedsføring**
Annoncering af programmet, så gæsterne kan vælge aften.

| Trin-ID | Trin-navn | Lean-type | Løsningsfokus (⭐) | Udførende aktør | Beskrivelse & udfordring |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `PROC-04` | **Saml billeder og DJ-beskrivelser** | 🟨 Necessary Non-Value Added | Nej | Bookeren / manageren | Materialet skal bruges til programmet. **Spild ved trin 4 (🟥 NVA):** Når en DJ-beskrivelse ikke kan bruges, skal den skrives om, før eventet kan annonceres. Det koster ekstra arbejde pr. opslag. |
| `PROC-05` | **Udgiv månedsprogrammet og opret eventet på Resident Advisor** | 🟨 Necessary Non-Value Added | Nej | Bookeren | Månedsplanen lægges ud i starten af måneden, og eventet oprettes på Resident Advisor. |
| `PROC-06` | **Del Instagram-stories i eventugen** | 🟨 Necessary Non-Value Added | Nej | Bookeren | Stories i selve ugen (deles automatisk til Facebook). Klubben er ikke på TikTok, fordi indhold med alkohol hurtigt bliver taget ned. |

#### **Fase 3: Afvikling af aftenen**
Selve klubaftenen, som gæsten betaler for.

| Trin-ID | Trin-navn | Lean-type | Løsningsfokus (⭐) | Udførende aktør | Beskrivelse & udfordring |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `PROC-07` | **Tag imod DJ'en og gennemgå pult og udstyr** | 🟨 Necessary Non-Value Added | Nej | Bookeren | Nødvendig forberedelse. Ved internationale DJs også afhentning i lufthavnen, hotel og artist dinner. |
| `PROC-08` | **Tag imod gæsterne og betjen bar og garderobe** | 🟩 Value Added | Nej | Aftenholdet (dør, bar, garderobe) | Gæsten møder klubben direkte: entré, drinks og garderobe. Her opstår omsætningen. |
| `PROC-09` | **DJ'en spiller. Bookeren tilpasser lys og lyd til dansegulvet** | 🟩 Value Added | Nej | DJ / bookeren | Kerneproduktet: musik, lys og lyd. Bookeren observerer publikums reaktion. |

#### **Fase 4: Opgørelse**
Registrering af aftenens tal og oplevelser efter lukning.

| Trin-ID | Trin-navn | Lean-type | Løsningsfokus (⭐) | Udførende aktør | Beskrivelse & udfordring |
| :--- | :--- | :--- | :---: | :--- | :--- |
| `PROC-10` | **Tæl op ved lukning og saml aftenholdets observationer** | 🟨 Necessary Non-Value Added | ⭐ **JA** | Shift manageren | Tal fra entré, bar og garderobe tælles op, og aftenholdets noter samles. Uafklaret, hvem der registrerer hvad (se afsnit 8). |
| `PROC-11` | **Mail night report med lineup, stemning og hændelser** | 🟨 Necessary Non-Value Added | ⭐ **JA** | Shift manageren | Et dokument med dato, event, lineup og noter om stemning, problemer og skader mailes og gemmes i en mappe. Reports søges frem på dato eller arrangør. |
| `PROC-12` | **Saml bar- og garderobetal i Excel til ejerne** | 🟨 Necessary Non-Value Added | ⭐ **JA** | Shift manageren | Indebar, udebar og garderobe skrives i et Excel-ark. Ejerne bruger tallene i månedsregnskabet, adskilt fra night reporten. |

---

## 3. Mermaid procesdiagram

Diagrammet viser de fire faser, Lean-klassificeringen, spildet ved trin 4 og de tre digitale indsatsområder (⭐) i opgørelsen:

```mermaid
flowchart TD
    %% Styling definitioner
    classDef va fill:#a8e6cf,stroke:#2d7f5e,stroke-width:2px,color:#0b3c26;
    classDef nva fill:#ff8b94,stroke:#b83b43,stroke-width:2px,color:#4a0e13;
    classDef nnva fill:#ffd3b6,stroke:#d48b48,stroke-width:2px,color:#542c08;
    classDef star fill:#fff2a8,stroke:#bfa100,stroke-width:3px,stroke-dasharray: 4 2,color:#3b3200;

    subgraph F1 ["Fase 1: Booking"]
        direction TB
        P1["1. Vælg dato, genre og DJs til aftenens publikum<br/><b>[VA]</b>"]:::va
        P2["2. Kontakt lokale DJs eller internationale agenter<br/><b>[NNVA]</b>"]:::nnva
        P3["3. Bekræft bookingen og aftal honorar<br/><b>[NNVA]</b>"]:::nnva
        P1 --> P2 --> P3
    end

    subgraph F2 ["Fase 2: Markedsføring"]
        direction TB
        P4["4. Saml billeder og DJ-beskrivelser<br/><b>[NNVA]</b>"]:::nnva
        W4["Spild ved trin 4:<br/>Omskrivning af ubrugelige DJ-tekster<br/><b>[NVA]</b>"]:::nva
        P5["5. Udgiv månedsprogrammet og opret eventet på Resident Advisor<br/><b>[NNVA]</b>"]:::nnva
        P6["6. Del Instagram-stories i eventugen<br/><b>[NNVA]</b>"]:::nnva
        P4 --> P5 --> P6
        P4 -. omarbejde .-> W4
        W4 -.-> P5
    end

    subgraph F3 ["Fase 3: Afvikling af aftenen"]
        direction TB
        P7["7. Tag imod DJ'en og gennemgå pult og udstyr<br/><b>[NNVA]</b>"]:::nnva
        P8["8. Tag imod gæsterne og betjen bar og garderobe<br/><b>[VA]</b>"]:::va
        P9["9. DJ'en spiller. Bookeren tilpasser lys og lyd<br/><b>[VA]</b>"]:::va
        P7 --> P8 --> P9
    end

    subgraph F4 ["Fase 4: Opgørelse"]
        direction TB
        P10["10. Tæl op ved lukning og saml observationer<br/><b>[NNVA] ⭐</b>"]:::nnva
        P11["11. Mail night report med lineup, stemning og hændelser<br/><b>[NNVA] ⭐</b>"]:::nnva
        P12["12. Saml bar- og garderobetal i Excel til ejerne<br/><b>[NNVA] ⭐</b>"]:::nnva
        P10 --> P11 --> P12
    end

    %% Overgange mellem faser
    P3 --> P4
    P6 --> P7
    P9 --> P10
```

---

## 4. Outputs (Procesoutput)

SIPOC-analysen giver to typer outputs: **primære værdiskabende outputs** og **spild-outputs**, der opstår i det nuværende setup.

### 4.1 Primære værdi-outputs (ønsket resultat)
- **`OUT-01` Til gæsterne:**  
  *Modtager:* Gæster.  
  *Indhold:* Offentligt program og en klubaften med DJ, dansegulv, bar og garderobe.
- **`OUT-02` Aftenens tal:**  
  *Modtager:* Manageren, bookeren, ejerne.  
  *Indhold:* Betalende gæster samt salg fra entré, bar og garderobe. Ifølge bookeren er 250 betalende gæster lavt og 600–700 en god aften.
- **`OUT-03` Night report:**  
  *Modtager:* Bookeren og manageren.  
  *Indhold:* Dato, event, lineup og noter om stemning, problemer og skader.
- **`OUT-04` Excel til ejerne:**  
  *Modtager:* Ejerne.  
  *Indhold:* Tal fra indebar, udebar og garderobe til månedsregnskabet.

### 4.2 Waste outputs (uønsket spild / Lean MUDA)
- **`WASTE-01` Omarbejde ved trin 4 (omskrevne DJ-tekster):**  
  Når en DJ-beskrivelse ikke kan bruges, må bookeren eller manageren skrive den om, før eventet kan annonceres. Det koster ekstra arbejde for hvert opslag.
- **`WASTE-02` Datagab ved trin 10–12 (opdelt datagrundlag):**  
  Lineup og stemning står i night reporten, salgstal i Excel og udgifter i månedsregnskabet. Ledelsen kan derfor ikke aflæse resultatet pr. klubaften ved lukning.
- **`WASTE-03` Uklar registrering:**  
  Det er ikke afklaret, hvem der registrerer hvilke tal, og om gæsteliste, bakkemønt og ledsagere tælles med i gæstetallet. Det gør tallene svære at sammenligne mellem aftener.

---

## 5. Customers (Kunder & modtagere)

| Kunde / modtager | Rolle / modtaget værdi eller dokument | Sårbarhed i AS-IS situationen |
| :--- | :--- | :--- |
| **Gæster** | Vælger aften ud fra programmet og kommer for musik, lyd og fællesskab i trygge rammer. | Et svagt eller sent annonceret program gør det sværere at vælge aften. Forkert musik får gæsterne til at gå tidligt (høj entré, men lavt barsalg). |
| **Bookeren** | Bruger tidligere night reports til at planlægge program og vurdere arrangører. | Skal lede i en mappe med mails og vurderer aftener ud fra erfaring frem for samlede tal. |
| **Manageren** | Følger barsalget og planlægger bemandingen. | Salgstal og noter om aftenen ligger to forskellige steder, så bemanding kan ikke kobles direkte til den enkelte aftens resultat. |
| **Ejerne** | Bruger Excel-tallene i månedsregnskabet. | Ser først resultatet på månedsniveau og kan ikke se, hvilke åbningsdage der giver overskud, og hvor tabene opstår. |

---

## 6. Løsningsfokus: oversigt over digitale indsatspunkter (⭐)

Følgende tre trin udgør datagabet i diagrammet og er dér, hvor den digitale løsning skal samle data, så ledelsen kan se resultatet pr. åbningsdag:

```
[PROC-10] Optælling og observationer ved lukning  ==> Fast registrering af entré, bar, garderobe og gæstetal ét sted
[PROC-11] Night report på mail                    ==> Struktureret night report (dato, event, lineup, stemning) koblet til aftenens tal
[PROC-12] Bar- og garderobetal i Excel            ==> Samlet datasæt med indtægter og udgifter pr. aften -> dashboard over overskud/tab pr. åbningsdag
```

**Ikke-digitalt forbedringspunkt (trin 4):** Krav om brugbart pressemateriale (billeder og beskrivelse) som en del af bookingaftalen i trin 3, så omskrivningen undgås.

---

## 7. Lean spildanalyse (MUDA-kortlægning)

SIPOC-diagrammet viser flere klassiske former for spild (muda):

1. **Overprocessing (overbearbejdning):** DJ-beskrivelser skrives om, fordi det modtagne materiale ikke kan bruges (trin 4).
2. **Defects (fejl):** Tal, der ikke kan sammenlignes, fordi det er uklart, hvem der registrerer hvad, og hvordan gæsteliste og bakkemønt tælles.
3. **Motion (unødig søgning):** Night reports skal findes i en mappe med mails, og tal skal hentes fra både Excel og månedsregnskabet.
4. **Waiting (ventetid):** Ejerne ser først resultatet, når månedsregnskabet er færdigt, i stedet for ved lukning.
5. **Non-utilized talent (uudnyttet talent):** Bookeren og manageren bruger tid på tekstarbejde og manuel datasøgning frem for program og planlægning.

---

## 8. Åbne spørgsmål (afklares med Natklubben)

- Hvem registrerer hvert tal (entré, indebar, udebar, garderobe)?
- Tælles gæsteliste, bakkemønt og ledsagere med i gæstetallet?
- Hvilke udgifter kan ejerne henføre til én aften (fx DJ-honorar, personale, fly og hotel)?
