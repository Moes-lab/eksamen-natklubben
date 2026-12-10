# Tilgængelighed (T151)

| | |
| --- | --- |
| Opgave | T151 – gennemgang af tilgængelighed i `src/app/(app)/**`, `src/components/**` og login-siden |
| Dato | 10.12.2026 |
| Mål | WCAG 2.2 niveau AA |
| Resultat | 14 fund, alle rettet. axe-core finder 0 fejl på 23 sider i 5 visninger. 6 forhold er accepteret (se nederst). |
| Test i repoet | [`tests/e2e/tilgaengelighed.spec.ts`](../tests/e2e/tilgaengelighed.spec.ts) (20 test × desktop og mobil) med hjælpefunktioner i [`tests/e2e/support/a11y.ts`](../tests/e2e/support/a11y.ts) |

## Metode

1. **Automatisk scanning.** axe-core 4.14.1 med reglerne for WCAG 2.0, 2.1 og 2.2 A/AA (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`). Alle 23 sider blev scannet for de tre roller i fem visninger: 320 px lyst tema, 412 px lyst og mørkt og 1280 px lyst og mørkt. Appen følger enhedens tema, så begge temaer tæller.
2. **Tastatur.** Fire sider blev gennemgået med Tab frem og Shift+Tab tilbage i fire visninger: login, dashboard, brugere og registrering. Ved hvert stop blev det målt, om fokusmarkeringen er synlig, og hvilken kontrast den har. Markeringens dele (outline, kant og ring) blev malet oven på baggrunden på et 1×1-canvas, som browseren selv maler dem. Der blev også målt, om topbjælken dækker fokus, og om nogen side bruger positiv `tabindex`.
3. **Visning på 320 px og tekstafstand.** 320 px svarer til 400 % zoom i et 1280 px vindue (WCAG 1.4.10). Alle sider blev også vist med den tekstafstand, en bruger må sætte med sit eget stylesheet (WCAG 1.4.12):
   - linjehøjde 1,5
   - bogstavafstand 0,12 em
   - ordafstand 0,16 em
   - afsnitsafstand 2 em

   Testen bruger også syvcifrede beløb, som et års tal for en klub kan have. Måleren finder tekst, der bliver skåret af, og tekst, der stikker ud af sin boks. Den måler bogstavernes bokse, ikke linjehøjden.
4. **Kodegennemgang** af punkterne i T151: labels, fokusrækkefølge, tastaturbetjening, kontrast, og at tab og mangler aldrig kun vises med farve.
5. **Regressionstest.** De vigtigste fund har hver en test i [`tilgaengelighed.spec.ts`](../tests/e2e/tilgaengelighed.spec.ts). For A11Y-9 til A11Y-14 blev testen skrevet før rettelsen og fejlede, indtil rettelsen virkede.

## Tjekliste fra T151

| Krav | Resultat | Belæg |
| --- | --- | --- |
| Labels på felter | Opfyldt | axe-reglerne for feltnavne (`label`, `select-name` og `aria-input-field-name`) giver 0 fund. Hvert felt har en `Label` med `htmlFor` eller et `aria-label`. Feltfejl hænger sammen med feltet via `aria-invalid` og `aria-describedby`, fx [`amount-input.tsx:64`](../src/components/forms/amount-input.tsx#L64) og [`guest-counts-section.tsx:103`](../src/components/registration/guest-counts-section.tsx#L103). |
| Fokusrækkefølge | Opfyldt | Rækkefølgen følger DOM'en. Ingen side bruger positiv `tabindex` (målt på alle gennemgange). Første stop er "Spring til indhold" ([`app-shell.tsx:101`](../src/components/app-shell.tsx#L101)). Dialoger holder fokus og giver det tilbage, når de lukker (Radix). |
| Tastaturbetjening | Opfyldt | Kun native elementer og Radix-komponenter. Valgknapperne er én radiogruppe, der betjenes med piletasterne ([`choice-group.tsx:43`](../src/components/forms/choice-group.tsx#L43)). Dialoger lukker med Escape. Fanerne på Sammenlign betjenes med piletasterne (Radix). |
| Kontrast | Opfyldt | axe `color-contrast` giver 0 fund i begge temaer. Fokusmarkeringen har mindst 3,78:1 i lyst tema og 3,89:1 i mørkt tema (tabel nedenfor). |
| Tab og mangler vises aldrig kun med farve | Opfyldt | Tab vises med ikon og ordet "Tab": [`day-table.tsx:137`](../src/components/day-table.tsx#L137) og [`result-panel.tsx:164`](../src/components/day/result-panel.tsx#L164). Nøgletallet hedder "Tabsdage". "Under mål" har ikon og tekst: [`day-table.tsx:156`](../src/components/day-table.tsx#L156) og [`result-panel.tsx:351`](../src/components/day/result-panel.tsx#L351). Mangler står under to overskrifter, "Skal udfyldes, før aftenen kan afsluttes" og "Mangler, men forhindrer ikke afslutning", med hvert sit ikon ([`completeness-panel.tsx:32`](../src/components/registration/completeness-panel.tsx#L32), [`:146`](../src/components/registration/completeness-panel.tsx#L146) og [`:149`](../src/components/registration/completeness-panel.tsx#L149)). |

## Fund og rettelser

| ID | WCAG | Fund | Rettelse | Efter |
| --- | --- | --- | --- | --- |
| A11Y-1 | 1.4.3 | Dæmpet tekst (`--muted-foreground`) havde 4,34:1 på dæmpet baggrund. | Farven er gjort mørkere: oklch(0,52), #696969 ([`globals.css:71`](../src/app/globals.css#L71)). | 5,04:1 på #f5f5f5 |
| A11Y-2 | 1.4.3 | Teksten på destruktive knapper havde for lav kontrast på knappens egen tone. Lyst tema: 4,0:1, og 3,82:1 i en dialogs bund. Mørkt tema: 4,24:1. | `--destructive` er ændret til rød 700 i lyst tema og rød 300 i mørkt tema ([`globals.css:74`](../src/app/globals.css#L74) og [`:109`](../src/app/globals.css#L109)). | Lyst: 5,35:1 og 4,85:1. Mørkt: 5,61:1 og ca. 4,95:1 |
| A11Y-3 | 2.4.1 | Man skulle tabbe gennem topbjælken og menuen på hver side. | Et "Spring til indhold"-link er første tabstop. Det vises, når det har fokus, og flytter fokus til `main#indhold` ([`app-shell.tsx:101`](../src/components/app-shell.tsx#L101)). | Test: "springlinket er første tabstop" |
| A11Y-4 | 1.4.11 / 2.4.7 | Fokusringen var for svag. Lyst tema: #a1a1a1 med 2,58:1. Mørkt tema: 1,87–1,88:1, fordi en outline-knap beholder sin mørke kant, når den har fokus. | `--ring` er #737373 i lyst tema, og kanten får fuld farve ved fokus. I mørkt tema er `--ring` oklch(0,87), #d4d4d4, og ringen alene giver kontrasten ([`globals.css:77`](../src/app/globals.css#L77), [`:112`](../src/app/globals.css#L112) og [`button.tsx:19`](../src/components/ui/button.tsx#L19)). | Lyst: 4,74:1. Mørkt: 3,94:1 på baggrund, 3,93:1 på kort, 3,67:1 på dæmpet flade og ca. 3,81:1 i en dialogs bund |
| A11Y-5 | 4.1.2 / 2.1.1 | Valgknapperne (fx stemning) var almindelige knapper uden rolle og tilstand. | De er nu `radiogroup` og `radio` med `aria-checked`. Kun det valgte punkt er et tabstop (roving tabindex), og piletasterne flytter valget ([`choice-group.tsx:30`](../src/components/forms/choice-group.tsx#L30)). | Test: "valgknapperne er én radiogruppe" |
| A11Y-6 | 1.4.3 | Kortet for en deaktiveret bruger var gjort gennemsigtigt. Det gav teksten 2,71:1 i lyst tema og 3,91:1 i mørkt tema. | Kortet får en dæmpet baggrund i stedet for gennemsigtighed ([`brugere/page.tsx:241`](../src/app/%28app%29/indstillinger/brugere/page.tsx#L241)). | axe: 0 fund |
| A11Y-7 | 2.4.2 | Alle sider havde samme titel. | Titelskabelonen "%s – Natklubben" ([`layout.tsx:20`](../src/app/layout.tsx#L20) og [`page-title.ts`](../src/lib/page-title.ts)) og et `layout.tsx` med titel for hvert af de 18 rutesegmenter. Et segment med undersider gentager skabelonen, fordi Next.js kun giver den videre ét niveau. | Test: "hver side har sin egen titel" |
| A11Y-8 | 1.3.1 | Korttitler var `div`'er, så siderne manglede overskrifter. | Hver side har én `h1`, og kortenes titler er `h2` ([`card.tsx:38`](../src/components/ui/card.tsx#L38)). | Test: "sider og afsnit har rigtige overskrifter" |
| A11Y-9 | 1.4.10 | På 320 px var 20 af 23 sider 11 px for brede, fordi topbjælkens række ikke kunne brydes. | Topbjælken brydes, så brugeren og knapperne kommer på deres egen linje ([`app-shell.tsx:110`](../src/components/app-shell.tsx#L110)). | 23 af 23 sider uden vandret scroll |
| A11Y-10 | 2.4.11 | Med Shift+Tab lå fokus under den klæbende topbjælke. Det skete ved 8 stop på registreringssiden. | Topbjælkens højde måles og bruges som `scroll-padding-top`, teknik C43 ([`app-shell.tsx:23`](../src/components/app-shell.tsx#L23) og [`globals.css:136`](../src/app/globals.css#L136)). | 0 stop dækket, frem og tilbage |
| A11Y-11 | 3.1.2 | Lukkeknappen i alle seks dialoger hed "Close" på engelsk, så en dansk skærmlæser udtalte den forkert. axe kan ikke se det. | Knappen hedder nu "Luk" ([`dialog.tsx:81`](../src/components/ui/dialog.tsx#L81) og [`:120`](../src/components/ui/dialog.tsx#L120)). | Test: "skærmlæseren læser dansk" |
| A11Y-12 | 1.4.10 | Et langt visningsnavn i topbjælken blev skåret af med "…" på 320 px. | Navnet brydes over flere linjer ([`app-shell.tsx:116`](../src/components/app-shell.tsx#L116)). | Test: "et langt navn i topbjælken vises helt" |
| A11Y-13 | 1.4.10 | På 320 px blev syvcifrede beløb i nøgletallene skåret af, fx "5.802.468,02 kr." i kortet "Aftenens udgifter". | Et beløb må brydes efter en tusindtalsseparator (`<wbr>`). Beløbet læses og kopieres uændret ([`money.tsx:6`](../src/components/money.tsx#L6)). Nøgletallene og barens tal bruger nu `Money`. | Test: "store beløb i nøgletallene brydes" |
| A11Y-14 | 1.4.12 | Med brugerens tekstafstand på 320 px blev der skåret tekst af eller tekst stak ud fem steder: | | Test: "brugerens tekstafstand skærer ingen tekst af" |
| | | – nøgletallet "Dækningsbidrag" | Et langt ord må brydes ([`kpi-cards.tsx:86`](../src/components/charts/kpi-cards.tsx#L86)). | |
| | | – aftenens tal løb ind i hinanden | Label og beløb må brydes ([`result-panel.tsx:155`](../src/components/day/result-panel.tsx#L155)). | |
| | | – mærket "Fordelt på flere aftener" | Mærkets tekst må brydes ([`udgifter/page.tsx:200`](../src/app/%28app%29/aftener/%5Bdato%5D/udgifter/page.tsx#L200)). | |
| | | – fanerne på Sammenlign gav 52 px vandret scroll | Fanerne brydes til en ekstra række ([`sammenlign/page.tsx:204`](../src/app/%28app%29/sammenlign/page.tsx#L204)). | |
| | | – akseteksterne i graferne | Akseteksten må gå ud i kortets margen ([`recharts-chart.tsx:114`](../src/components/evilcharts/ui/recharts-chart.tsx#L114)). | |

## Målinger efter rettelserne

**axe-core:** 0 fund på 23 af 23 sider i alle fem visninger (320 px lyst, 412 px lyst og mørkt, 1280 px lyst og mørkt).

**Tastatur og fokus.** "Tegnet af browseren" er stop på datofelternes kalenderknap; se næste afsnit.

| Visning | Side | Stop | Tegnet af browseren | Laveste fokuskontrast | Delvist dækket af topbjælken |
| --- | --- | --- | --- | --- | --- |
| lys | Login | 3 | 0 | 3,78:1 | 0 |
| lys | Dashboard | 26 | 3 | 4,74:1 | 0 |
| lys | Brugere | 53 | 0 | 3,78:1 | 0 |
| lys | Registrering | 32 | 0 | 3,78:1 | 0 |
| mørk | Login | 3 | 0 | 3,89:1 | 0 |
| mørk | Dashboard | 26 | 3 | 3,94:1 | 0 |
| mørk | Brugere | 53 | 0 | 3,89:1 | 0 |
| mørk | Registrering | 32 | 0 | 3,89:1 | 0 |

Tallene gælder både 412 px og 1280 px. Alle stop har en synlig markering. Første stop er "Spring til indhold" på alle sider bag login. Antallet af stop på Brugere følger antallet af brugere. Ved målingen var der også E2E-testenes brugere.

**320 px og tekstafstand:** 0 sider med vandret scroll og 0 tekster, der bliver skåret af eller stikker ud. Det gælder ved 320, 412 og 1280 px med og uden brugerens tekstafstand.

## Fokus på datofelternes kalenderknap

I Chromium har dato- og månedsfelter en kalenderknap, som ligger i browserens egen shadow DOM. Når knappen har fokus, matcher feltet ikke `:focus`, og appens CSS kan ikke style den. Browseren tegner selv en ramme om ikonet: mørk i lyst tema og lys i mørkt tema. Skærmbilleder blev taget under testen. WCAG 1.4.11 undtager udseende, som brugeragenten bestemmer, og som forfatteren ikke har ændret. De tre stop pr. dashboard tæller derfor ikke med i kontrastmålingen.

## Accepterede forhold

| ID | Forhold | Begrundelse |
| --- | --- | --- |
| T-1 | Grafernes tooltip vises ved hover og fokus og kan ikke lukkes med Escape (1.4.13). | Grafbiblioteket har ingen mulighed for det. Tooltippen har ingen oplysninger, der kun står dér: tallene står i tabellen under graferne ("Tallene står også i tabellen", [`dashboard/page.tsx:168`](../src/app/%28app%29/dashboard/page.tsx#L168)). |
| T-2 | Grafernes serier skelnes på farve og forklaring (1.4.1). | Graferne supplerer tabellen, som har de samme tal. Forklaringen nævner hver serie med navn. |
| T-3 | Tekstfelternes kant har under 3:1 (`--input`). | W3C's forklaring af 1.4.11 kræver ikke, at et tekstfelts kant har 3:1, når feltet kan identificeres på anden måde. Her står hvert felt under sin synlige label ([kilde](https://www.w3.org/WAI/WCAG21/Understanding/non-text-contrast.html)). |
| T-4 | Datofelternes format og kalender følger browserens sprog, fx "January 2020" i en engelsk browser. | Felterne er browserens egne. På en dansk telefon eller computer vises de på dansk. |
| T-5 | Ordet "Night report" er engelsk. | Det er klubbens eget navn for rapporten og bruges sådan i hverdagen. WCAG 3.1.2 undtager ord, der er blevet en del af sproget. |
| T-6 | Ingen manuel test med skærmlæser (NVDA, VoiceOver eller TalkBack). | Den automatiske test dækker navne, roller og tilstande, men ikke hvordan oplæsningen føles. Brugertesten i T153 bør have en deltager, der bruger skærmlæser eller zoom. |

## Sådan gentages testen

Start appen, og kør specs'en mod den på desktop og mobil:

```powershell
$env:E2E_BASE_URL = "http://localhost:3000"
npm run test:e2e -- tests/e2e/tilgaengelighed.spec.ts
```

Specs'en opretter sine egne data i september 2020 (`specMonth(8)`). Den kan køres igen på den samme database.
