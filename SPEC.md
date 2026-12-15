# SPEC.md — Urenregistratie- en planningsportaal De Kleuterspecialist

> Dit is de functionele en technische specificatie. Claude Code: lees dit document voordat je code schrijft en verwijs bij twijfel terug naar het betreffende hoofdstuk.
> Versie 1.0 — augustus 2026

---

## 1. Doel en context

De Kleuterspecialist verzorgt trainingen en observaties bij basisscholen. Er is één medewerker in dienst (mogelijk later meer). Zij plant zelf haar afspraken met scholen, werkt vanuit huis en reist naar klanten.

De app moet vier dingen doen:

1. **Registreren** — afspraken vastleggen. Niet elke afspraak heeft een school: een afspraak is **op school** (training, observatie; uren automatisch berekend) of **anders** (literatuurstudie, overig, niet beschikbaar; uren zelf ingevuld). Zie 4.5.
2. **Plannen** — een agenda die laat zien wat wanneer staat gepland
3. **Verantwoorden** — een urenoverzicht dat aantoont dat de jaarurennorm gehaald wordt
4. **Ritten bijhouden** — gereden kilometers vastleggen voor de kilometervergoeding, per maand af te drukken of als Excel te downloaden (6.7)

De urenregistratie is wettelijk verplicht (Arbeidstijdenwet) en moet betrouwbaar en herleidbaar zijn.

### Gebruikers

| Rol | Wie | Wat mag deze |
|---|---|---|
| `beheerder` | Sander (eigenaar) | Alles: eigen én andermans gegevens, medewerkersbeheer, urenverantwoording, instellingen |
| `medewerker` | De trainer(s) | Eigen afspraken en uren; klantgegevens delen zij met de beheerder |

---

## 2. Vaste uitgangspunten

Deze waarden zijn besloten en mogen niet worden gewijzigd zonder overleg.

| Uitgangspunt | Waarde |
|---|---|
| Jaarurennorm bij 1,0 fte | **1659 uur** |
| Fulltime werkweek | 40 uur |
| Vakanties | Vallen **buiten** de norm (1659 = 40 × 41,48 weken) |
| Referentieperiode | Kalenderjaar, 1 januari t/m 31 december |
| Standplaats medewerker | Laaressingel, Enschede |
| Vakantieregio | Noord |
| Eigen reistijd per dag | 2,0 uur (instelbaar) |
| Training | 3,0 uur op locatie + 3,0 uur voorbereiding = 6,0 uur |
| Observatie | 3,5 uur op locatie + 1,0 uur voorbereiding = 4,5 uur |
| Doelapparaat | Laptop, minimaal 1280px breed |
| Taal interface | Nederlands |

### Nog te bevestigen vóór livegang

- Contracturen per week van de medewerker (bepaalt de werktijdfactor)
- Datum indiensttreding (bepaalt de berekening naar rato in het eerste jaar)

Bouw de app zo dat deze twee als instelbare velden in het beheerdersportaal staan — niet in code.

---

## 3. Techniek

| Onderdeel | Keuze |
|---|---|
| Framework | Next.js (App Router), TypeScript, React Server Components |
| Styling | Tailwind CSS + shadcn/ui |
| Agenda | FullCalendar (gratis versie, `dayGridMonth` / `timeGridWeek` / `timeGridDay`) |
| Database | PostgreSQL via Supabase, regio EU Frankfurt |
| Auth | Supabase Auth, e-mail + wachtwoord, TOTP-tweestapsverificatie |
| Autorisatie | Row Level Security in Postgres |
| Datumbewerking | `date-fns` met locale `nl` |
| Afstanden | Google Maps Routes API, alleen vanaf de server; plaatsnamen en adressen voorstellen via de PDOK Locatieserver (5.7) |
| E-mail | De weekmail (6.6) via de mailserver van het eigen domein (SMTP, `nodemailer`), alleen vanaf de server |
| Formulieren | `react-hook-form` + `zod` |
| Hosting | Vercel |
| Domein | `portaal.dekleuterspecialist.nl` (CNAME bij Strato) |
| Back-up | Nachtelijke `pg_dump` naar Strato HiDrive Objektspeicher (S3-compatibel) |

### Twee omgevingen

- `kleuterspecialist-dev` — testgegevens, verzonnen scholen en personen
- `kleuterspecialist-prod` — pas vullen na oplevering van fase 4

**Nooit echte persoonsgegevens in dev.**

---

## 4. Datamodel

Alle tabel- en kolomnamen in het Nederlands, `snake_case`, enkelvoudige primaire sleutel `id` (uuid).
Alle tabellen hebben `aangemaakt_op` en `gewijzigd_op` (timestamptz).

### 4.1 `profielen`

```sql
id                    uuid primary key
auth_gebruiker_id     uuid unique references auth.users(id) on delete cascade
voornaam              text not null
achternaam            text not null
email                 text not null unique
telefoon              text
rol                   text not null check (rol in ('beheerder','medewerker'))
standplaats_adres     text
standplaats_postcode  text
standplaats_plaats    text
standplaats_lat       numeric(9,6)
standplaats_lng       numeric(9,6)
in_dienst_vanaf       date
uit_dienst_per        date
actief                boolean not null default true
```

De standplaats is het thuisadres van de medewerker. Zij stelt het zelf in op het tabblad Ritten (6.7).

### 4.2 `contracten`

Meerdere per medewerker; bij urenwijziging een nieuw contract met nieuwe ingangsdatum.

```sql
id                     uuid primary key
profiel_id             uuid not null references profielen(id)
ingangsdatum           date not null
einddatum              date
uren_per_week          numeric(5,2) not null
werktijdfactor         numeric(5,4) generated always as (uren_per_week / 40) stored
norm_fulltime          numeric(7,2) not null default 1659
referentieperiode_start date not null default '2026-01-01'  -- alleen dag+maand relevant
```

De persoonlijke jaarnorm wordt **altijd berekend** als `norm_fulltime × werktijdfactor`, nooit los ingevoerd.

### 4.3 `klanten`

```sql
id                       uuid primary key
naam                     text not null          -- naam van de school
plaats                   text not null
adres                    text
postcode                 text
land                     text default 'NL'
lat                      numeric(9,6)
lng                      numeric(9,6)
reistijd_enkel_minuten   integer                -- vanaf standplaats medewerker
reisafstand_enkel_km     numeric(6,1)
reisgegevens_bijgewerkt_op timestamptz
telefoon_algemeen        text
email_algemeen           text
website                  text
notitie                  text
actief                   boolean not null default true
aangemaakt_door          uuid references profielen(id)
```

Index op `lower(naam)` en `lower(plaats)` voor het zoekveld met automatisch aanvullen.

### 4.4 `contactpersonen`

```sql
id           uuid primary key
klant_id     uuid not null references klanten(id) on delete cascade
naam         text not null
functie      text
telefoon     text
email        text
is_primair   boolean not null default false
notitie      text
```

Maximaal één `is_primair = true` per klant (afdwingen met een partial unique index).

### 4.5 `activiteitsoorten`

Instelbaar in het beheerdersportaal. **Nooit hardcoderen in de applicatiecode.**

Niet elke afspraak heeft een school. De soorten vallen in twee groepen:

- **Op school** (`handmatige_uren = false`) — Training en Observatie. De afspraak hoort bij een school. De uren liggen per soort vast. Reistijd hoort niet bij de afspraak maar bij de rit (5.2).
- **Anders** (`handmatige_uren = true`) — Literatuurstudie, Overig en Niet beschikbaar. Geen school, dus ook geen contactpersoon, geen voorbereiding en geen reistijd. De medewerker vult het aantal uren per afspraak zelf in.

```sql
id                 uuid primary key
naam               text not null unique
uren_op_locatie    numeric(4,2) not null              -- 0 bij 'anders'
uren_voorbereiding numeric(4,2) not null              -- 0 bij 'anders'
kleur              text not null default '#3b82f6'   -- voor de agenda
volgorde           integer not null default 0
handmatige_uren    boolean not null default false     -- true bij 'anders': geen school, uren zelf ingevuld
urencategorie      text check (urencategorie in
                     ('inlezen_trainingen','literatuur_lezen','overleg','overig'))
                                                      -- alleen bij 'anders': categorie van de uren (4.7)
telt_als_werktijd  boolean not null default true      -- false: wel in de agenda, telt nergens mee
actief             boolean not null default true
```

Startgegevens:

| naam | uren_op_locatie | uren_voorbereiding | handmatige_uren | urencategorie | telt_als_werktijd |
|---|---|---|---|---|---|
| Training | 3,00 | 3,00 | false | — | true |
| Observatie | 3,50 | 1,00 | false | — | true |
| Literatuurstudie | 0,00 | 0,00 | true | `literatuur_lezen` | true |
| Overig | 0,00 | 0,00 | true | `overig` | true |
| Niet beschikbaar | 0,00 | 0,00 | true | — | false |

Bij 'anders' staan de uren niet bij de soort maar bij de afspraak (4.6). De eerdere startsoort 'Anders', één soort met handmatige uren, is vervangen door deze drie.

Of een soort op school of anders is, ligt vast zodra er afspraken aan hangen. Wisselen zou de betekenis van die afspraken met terugwerkende kracht veranderen. `telt_als_werktijd` blijft wel te wijzigen en geldt dan ook voor bestaande afspraken.

### 4.6 `afspraken`

```sql
id                    uuid primary key
klant_id              uuid references klanten(id)   -- leeg bij een afspraak 'anders'
contactpersoon_id     uuid references contactpersonen(id)
medewerker_id         uuid not null references profielen(id)
activiteitsoort_id    uuid not null references activiteitsoorten(id)

titel                 text not null            -- naam van de training; bij 'anders' een omschrijving
datum                 date not null
dagdeel               text not null check (dagdeel in ('ochtend','middag','hele_dag','anders'))
anders_omschrijving   text                     -- verplicht als dagdeel = 'anders'
starttijd             time
eindtijd              time

voorbereiding_datum   date not null            -- default = datum, aanpasbaar
uren_op_locatie       numeric(4,2) not null    -- overgenomen uit activiteitsoort
uren_voorbereiding    numeric(4,2) not null
reistijd_enkel_minuten integer                 -- telt niet meer mee; reistijd komt uit de ritten (5.2)
reisafstand_enkel_km  numeric(6,1)
reisgegevens_bron     text check (reisgegevens_bron in ('automatisch','handmatig'))

status                text not null default 'gepland'
                      check (status in ('gepland','voltooid','geannuleerd','verzet'))
voltooid_op           timestamptz
voorbereiding_gedaan  boolean not null default false
verzet_naar_id        uuid references afspraken(id)

afspraken_met_klant   text
notitie               text

gewijzigd_door        uuid references profielen(id)
```

**Op school of anders.** Of een afspraak een school heeft, volgt uit de soort (4.5):

- **Op school:** `klant_id` is verplicht. De uren worden bij het opslaan overgenomen uit de soort. De reistijdkolommen worden niet meer gevuld en tellen niet mee: reistijd komt uit de ritten (5.2). Ze blijven staan voor eerdere gegevens.
- **Anders:** `klant_id`, `contactpersoon_id`, de reisgegevens en `afspraken_met_klant` blijven leeg. De zelf ingevulde uren staan in `uren_op_locatie`, `uren_voorbereiding` is 0 en `voorbereiding_datum` is gelijk aan `datum`. Een datum is verplicht.

De database staat een lege `klant_id` toe. Dat een afspraak op school ook echt een school heeft, controleert de server bij het opslaan.

**Waarschuwing in de UI bij `notitie` en `afspraken_met_klant`:**
> Alleen zakelijke afspraken. Geen namen of bijzonderheden van individuele leerlingen.

### 4.7 `urenregels`

Alle uren komen hier samen — zowel automatisch afgeleid uit afspraken als handmatig geboekt.

```sql
id              uuid primary key
medewerker_id   uuid not null references profielen(id)
datum           date not null
afspraak_id     uuid references afspraken(id) on delete cascade
categorie       text not null
uren            numeric(5,2) not null check (uren >= 0)
toelichting     text
bron            text not null check (bron in ('automatisch','handmatig'))
```

Toegestane categorieën:

| Categorie | In scope fase 1–5 |
|---|---|
| `op_locatie` | ja |
| `voorbereiding` | ja |
| `reistijd` | ja |
| `inlezen_trainingen` | ja |
| `literatuur_lezen` | ja |
| `administratie` | ja |
| `overleg` | ja |
| `scholing` | ja |
| `acquisitie` | ja |
| `overig` | ja |
| `verlof` | nee — later |
| `ziekte` | nee — later |
| `feestdag` | nee — later |

De laatste drie staan wel in de check-constraint zodat ze later zonder migratie te gebruiken zijn.

Uren van een afspraak 'anders' vallen onder de `urencategorie` van de soort (4.5): Literatuurstudie onder `literatuur_lezen`, Overig onder `overig`.

### 4.8 `niet_inzetbare_dagen`

```sql
id            uuid primary key
datum         date not null unique
soort         text not null check (soort in ('schoolvakantie','feestdag','overig'))
omschrijving  text not null
regio         text not null default 'Noord'
```

Per schooljaar vullen met de officiële vakantiedata van regio Noord plus nationale feestdagen. Bepaalt over hoeveel dagen de jaarnorm wordt uitgesmeerd (zie hoofdstuk 5.4). Uren boeken op deze dagen blijft toegestaan.

### 4.9 `instellingen`

Eén rij, key-value of vaste kolommen.

```sql
eigen_reistijd_uren_per_dag   numeric(4,2) not null default 2.00
kilometervergoeding_per_km    numeric(5,3)     -- € 0,25; geldt voor nieuwe ritten (4.11)
reistijd_afronding_minuten    integer not null default 5
max_uren_per_dag_waarschuwing numeric(4,2) not null default 12.00
```

### 4.10 `wijzigingslog`

```sql
id            uuid primary key
gebruiker_id  uuid references profielen(id)
tabel         text not null
record_id     uuid not null
actie         text not null check (actie in ('insert','update','delete'))
oude_waarde   jsonb
nieuwe_waarde jsonb
tijdstip      timestamptz not null default now()
```

Vullen met database-triggers op `afspraken`, `urenregels` en `ritten`. Alleen leesbaar voor de beheerder, nooit bewerkbaar.

### 4.11 `ritten`

Gereden ritten voor de kilometervergoeding, één rij per rit.

```sql
id                 uuid primary key
medewerker_id      uuid not null references profielen(id)
datum              date not null
doel               text not null                  -- doel van de rit
van_plaats         text not null                  -- plaats, adres, school met adres, of 'Thuis'
naar_plaats        text not null
heen_en_terug      boolean not null default false -- "vice versa": de km tellen dubbel
km_enkel           numeric(6,1) not null check (km_enkel > 0)
vergoeding_per_km  numeric(5,3) not null          -- vastgelegd bij het opslaan
reisduur_enkel_minuten      integer               -- routeplanner, zonder files, afgerond (5.2, 5.6)
afwijkende_reistijd_minuten integer               -- door de medewerker ingevuld, hele rit
```

- De reistijd van de rit telt mee voor de uren (5.2). `reisduur_enkel_minuten` komt uit de routeplanner, net als de kilometers. Bij files of een omleiding vult de medewerker met **Afwijkende reistijd** de werkelijke reistijd van de hele rit in (bij vice versa heen en terug samen); die gaat dan voor. Een verantwoording is niet nodig.

- Van en naar zijn een plaats ("Hengelo"), een adres ("Schoolweg 5, 5678 CD Hengelo") of een school uit `klanten`, als naam met adres ("De Proeftuin, Schoolweg 5, 5678 CD Hengelo"). Naam en adres staan zo in de rit zelf, zodat ook later nog te zien is waar de rit heen ging. 'Thuis' staat voor het thuisadres van de medewerker: de standplaats in `profielen` (4.1).
- De vergoeding per km wordt bij het opslaan overgenomen uit `instellingen.kilometervergoeding_per_km`. Een latere wijziging van de vergoeding verandert eerdere ritten dus niet, net zoals bij de uren van een afspraak (4.6).
- Er is geen aparte tabel met plaatsen: de keuzelijst haalt de eerder gebruikte plaatsen uit de ritten zelf.

**Waarschuwing in de UI bij `doel`:** dezelfde privacywaarschuwing als bij de vrije tekstvelden van een afspraak (4.6).

### 4.12 `verstuurde_facturen`

Bij welke gedane training de beheerder de school een factuur heeft gestuurd (6.6).

```sql
id               uuid primary key
afspraak_id      uuid not null unique references afspraken(id) on delete cascade
verstuurd_op     date not null                  -- de dag waarop het vinkje is gezet
vastgelegd_door  uuid references profielen(id)
```

- Dit is alleen de registratie dát er een factuur is gestuurd. Het portaal maakt zelf geen facturen (hoofdstuk 10).
- Alleen bij een afspraak op school met status `voltooid`. Uitvinken verwijdert de rij. Elke wijziging komt in het wijzigingslog (4.10).

### 4.13 `weekmails`, `weekmail_trainingen` en `weekmail_pogingen`

Welke weekmails er zijn verstuurd (6.6), welke gedane trainingen daarin stonden, en wat er bij elke automatische poging gebeurde.

```sql
-- weekmails
id                 uuid primary key
week               text not null                -- ISO-week, '2026-W44'
automatisch        boolean not null             -- true: de vaste weekmail; false: met de knop
verzonden_op       timestamptz                  -- leeg zolang de mail onderweg is
aantal_trainingen  integer not null default 0

-- weekmail_trainingen
id                 uuid primary key
weekmail_id        uuid not null references weekmails(id) on delete cascade
afspraak_id        uuid not null unique references afspraken(id) on delete cascade

-- weekmail_pogingen
id                 uuid primary key
week               text not null                -- ISO-week van de aanroep
uitkomst           text not null                -- 'verstuurd', 'al-verstuurd', 'buiten-venster', 'niet-ingesteld' of 'fout'
melding            text                         -- bij een fout: wat er misging, zonder persoonsgegevens
aantal_trainingen  integer
```

- Hooguit één automatische weekmail per week: een unieke index op `week` waar `automatisch` waar is.
- Een automatische weekmail die tien minuten na het vastleggen nog niet is verzonden, is halverwege gestrand. Die rij gaat bij de volgende poging weg, zodat het opnieuw kan.
- Een training staat hooguit één keer in een weekmail: `afspraak_id` is uniek. Wordt een training uitgevinkt en later opnieuw afgevinkt, dan komt hij niet nog eens in de mail.
- `weekmail_pogingen` krijgt een regel bij elke aanroep van Vercel voor de weekmail, ook als er niets te doen was. Alleen de server schrijft erin, met de geheime sleutel. Er staan geen namen of adressen in. Regels ouder dan 90 dagen gaan weg.

### 4.14 `verblijfskosten`

Verblijfskosten die een medewerker declareert, zoals een hotel (6.7).

```sql
id                       uuid primary key
medewerker_id            uuid not null references profielen(id)
datum                    date not null
omschrijving             text not null                 -- bijvoorbeeld "Hotel, 1 nacht"
bedrag                   numeric(8,2) not null check (bedrag > 0)
doel                     text not null                 -- waarvoor; met privacywaarschuwing
betaald_op               date                          -- leeg zolang niet betaald
betaald_vastgelegd_door  uuid references profielen(id)
```

- De bon staat niet in het portaal: de medewerker mailt een kopie naar de beheerder.
- Een medewerker kan een declaratie toevoegen, wijzigen en verwijderen zolang `betaald_op` leeg is, en kan hem niet zelf op betaald zetten. De database bewaakt dat. Elke wijziging komt in het wijzigingslog (4.10).

---

## 5. Rekenregels

Dit hoofdstuk is de kern. Bouw hier **geautomatiseerde tests** voor, met exact de voorbeelden hieronder.

### 5.1 Uren per afspraak

```
basisuren = uren_op_locatie + uren_voorbereiding
```

| Activiteitsoort | Op locatie | Voorbereiding | Totaal |
|---|---|---|---|
| Training | 3,0 | 3,0 | **6,0** |
| Observatie | 3,5 | 1,0 | **4,5** |
| Literatuurstudie, Overig (anders) | — | — | **zelf ingevuld** |
| Niet beschikbaar (anders) | — | — | **telt niet mee** |

De voorbereidingsuren worden geboekt op `voorbereiding_datum`, de locatie-uren op `datum`. Standaard zijn die gelijk, maar ze mogen verschillen.

Een afspraak heeft geen reistijd: die komt uit de ritten (5.2).

**Afspraken 'anders'** hebben geen school, dus geen voorbereiding. De zelf ingevulde uren tellen op `datum`, in de urenverantwoording onder de `urencategorie` van de soort. Een soort met `telt_als_werktijd = false`, zoals Niet beschikbaar, staat wel in de agenda maar telt nergens mee: niet in de dagtotalen, niet in de waarschuwing bij lange dagen en niet in de jaarnorm.

### 5.2 Reistijd per dag

Reistijd komt uit de rittenregistratie (4.11, 6.7), niet uit de afspraken. Pas als een rit is ingevuld, telt de reistijd mee. Dat geldt met terugwerkende kracht, voor alle afspraken en ritten.

```
reistijd_rit   = afwijkende_reistijd_minuten                          als ingevuld
               = reisduur_enkel_minuten × 2   bij heen en terug       anders
               = reisduur_enkel_minuten       bij een enkele reis
enkele_reizen  = 2 bij heen en terug, anders 1

reistijd_dag   = Σ reistijd_rit ÷ 60                (alle ritten van die dag)
eigen_tijd_dag = MIN(eigen_reistijd ; enkele_reizen_dag × eigen_reistijd ÷ 2 ; reistijd_dag)
werktijd_dag   = MAX(0 ; reistijd_dag − eigen_tijd_dag)

eigen_reistijd = instellingen.eigen_reistijd_uren_per_dag  (2,0)
```

Per enkele reis is de eerste **een uur** eigen tijd, met een maximum van **2 uur per dag**. Alle ritten tellen, ook naar een overleg of netwerkbijeenkomst. Een rit zonder bekende reistijd telt nergens mee, ook niet bij de eigen tijd; het tabblad Ritten meldt hem.

**Testgevallen** (eigen reistijd 2,0):

| Ritten op één dag | Reistijd | Eigen tijd | Werktijd |
|---|---|---|---|
| Vice versa, 2 × 35 min | 1,17 | 1,17 | **0,00** |
| Vice versa, 2 × 60 min | 2,00 | 2,00 | **0,00** |
| Vice versa, afwijkende reistijd 2 uur 2 min | 2,03 | 2,00 | **0,03** |
| Vice versa, 2 × 90 min | 3,00 | 2,00 | **1,00** |
| Vice versa, 2 × 135 min | 4,50 | 2,00 | **2,50** |
| Vice versa, berekend 2 × 60 min, door files 2 uur 45 min | 2,75 | 2,00 | **0,75** |
| Eén enkele reis van 90 min | 1,50 | 1,00 | **0,50** |
| Drie enkele reizen: 30 + 90 + 30 min | 2,50 | 2,00 | **0,50** |
| Twee ritten vice versa: 2 × 45 en 2 × 30 min | 2,50 | 2,00 | **0,50** |

**Reistijd en de telwijzen (5.4):** een rit is gereden, dus de reistijd telt in **gepland** en in **gerealiseerd**. Een geplande training in de toekomst heeft nog geen reistijd.

**Eerder handmatig geboekte reistijd** (categorie `reistijd`) blijft meetellen. Nieuwe reistijd boekt de medewerker niet meer als urenregel, maar via een rit.

### 5.3 Uren per dag

```
werkuren_dag = Σ uren_op_locatie (afspraken met datum = dag, status ≠ geannuleerd)
             + Σ uren_voorbereiding (afspraken met voorbereiding_datum = dag,
                                     status ≠ geannuleerd OF voorbereiding_gedaan = true)
             + werktijd_dag uit de ritten (5.2)
             + Σ handmatige urenregels op die dag
```

Bij een afspraak 'anders' staan de zelf ingevulde uren in `uren_op_locatie`; ze tellen dus mee in de eerste regel. Afspraken van een soort met `telt_als_werktijd = false` (Niet beschikbaar) tellen in geen enkele regel mee.

Waarschuw bij `werkuren_dag > 12` (Arbeidstijdenwet-grens voor volwassenen). Uren van Niet beschikbaar tellen daarbij niet mee.

**Voorbeeld — één training in Zwolle, rit vice versa (2 × 60 min):**
```
op locatie          3,00
voorbereiding       3,00
reistijd  2,00 − 2,00 = 0,00
------------------------
totaal              6,00 uur
```

**Voorbeeld — één training in Utrecht, rit vice versa (2 × 110 min):**
```
op locatie          3,00
voorbereiding       3,00
reistijd  3,67 − 2,00 = 1,67
------------------------
totaal              7,67 uur
```

**Voorbeeld — observatie in Hengelo, rit vice versa (2 × 15 min), voorbereiding dag ervoor:**
```
Dag van de observatie:  3,50 op locatie + 0,00 reistijd = 3,50 uur
Dag ervoor:             1,00 voorbereiding              = 1,00 uur
```

**Voorbeeld — training zonder reistijd, 2,5 uur literatuurstudie en 4 uur niet beschikbaar op dezelfde dag:**
```
training op locatie       3,00
training voorbereiding    3,00
literatuurstudie          2,50
niet beschikbaar (4,00)   telt niet mee
------------------------
totaal                    8,50 uur
```

### 5.4 Jaarurennorm-balans

**Stap 1 — persoonlijke norm:**
```
werktijdfactor        = uren_per_week ÷ 40
persoonlijke_jaarnorm = norm_fulltime (1659) × werktijdfactor
```

| Uren/week | wtf | Jaarnorm |
|---|---|---|
| 8 | 0,20 | 331,80 |
| 16 | 0,40 | 663,60 |
| 20 | 0,50 | 829,50 |
| 24 | 0,60 | 995,40 |
| 32 | 0,80 | 1.327,20 |
| 40 | 1,00 | 1.659,00 |

**Stap 2 — verdelen over inzetbare dagen, níet over 52 weken:**

De 1659 uur is 40 uur × 41,48 weken; de vakanties zitten er al uit. Zou je de norm over alle kalenderweken uitsmeren, dan lijkt het in juli alsof er achterstand is ontstaan.

```
inzetbare_dagen(periode) = aantal ma t/m vr in periode
                           − dagen in niet_inzetbare_dagen

verstreken_deel = inzetbare_dagen(1 jan .. vandaag)
                  ÷ inzetbare_dagen(1 jan .. 31 dec)

verwachte_uren  = persoonlijke_jaarnorm × verstreken_deel
saldo           = gerealiseerde_uren − verwachte_uren
```

Effect: de normlijn **staat stil tijdens schoolvakanties** en loopt tijdens schoolweken.

**Controle dat het model klopt.** De norm van 1659 uur staat gelijk aan 41,48 werkweken × 40 uur, oftewel **207,4 inzetbare dagen** per jaar. Reken je 2027 na met de vakantiedata van regio Noord, dan kom je uit op 261 weekdagen − 51 vakantiedagen = 210, minus circa vier losse feestdagen buiten de vakanties ≈ **206 dagen**. Dat sluit aan bij de 207,4 uit de norm. Vult de beheerder de tabel goed, dan komt de berekening dus vanzelf op het juiste aantal uit. Bouw hier een controle op: wijkt het aantal inzetbare dagen meer dan 5% af van 207,4, toon dan een waarschuwing dat de vakantiedata waarschijnlijk onvolledig zijn ingevoerd.

**Stap 3 — eerste jaar naar rato:**
```
norm_eerste_jaar = persoonlijke_jaarnorm
                 × inzetbare_dagen(ingangsdatum .. 31 dec)
                 ÷ inzetbare_dagen(1 jan .. 31 dec)
```

**Gepland versus gerealiseerd:**

| Kolom | Wat telt mee |
|---|---|
| Gepland | Alle afspraken met status `gepland` of `voltooid`, ook toekomstige |
| Gerealiseerd | Alleen status `voltooid`, plus alle handmatige urenregels en de reistijd uit de ritten |

Alleen **gerealiseerd** telt mee voor het saldo.

Dit geldt ook voor afspraken 'anders': Literatuurstudie en Overig tellen als gerealiseerd zodra ze als gedaan zijn afgevinkt. Niet beschikbaar telt in geen van beide kolommen.

### 5.5 Statusregels

| Status | Locatie-uren tellen | Voorbereidingsuren tellen |
|---|---|---|
| `gepland` | alleen in kolom "gepland" | alleen in kolom "gepland" |
| `voltooid` | ja | ja |
| `geannuleerd` | nee | alleen als `voorbereiding_gedaan = true` |
| `verzet` | nee (telt bij de nieuwe afspraak) | alleen als `voorbereiding_gedaan = true` |

De status van een afspraak doet niets met de reistijd: die komt uit de ritten (5.2).

### 5.6 Afronding

- Uren opslaan met 2 decimalen
- **Automatisch berekende** reisduur van een rit afronden op `reistijd_afronding_minuten` (standaard 5) vóór opslag. Een afwijkende reistijd blijft exact zoals ingevoerd — daarom kent het testgeval van 2 uur 2 minuten in 5.2 geen afronding.
- Weergave in de interface: uren met komma als decimaalteken (`6,50`), nooit met punt
- Optioneel naast de decimale weergave ook `6u30` tonen

### 5.7 Ritten en kilometervergoeding

```
km_rit      = km_enkel × 2   bij heen en terug ("vice versa")
            = km_enkel       anders
bedrag_rit  = km_rit × vergoeding_per_km, afgerond op hele centen
maandtotaal = Σ km_rit  en  Σ bedrag_rit
```

Het totaalbedrag is de som van de **afgeronde** bedragen per rit, niet het totaal aantal kilometers × de vergoeding. Zo tellen de regels in het overzicht en in de Excel precies op tot het totaal, ook als de vergoeding halverwege de maand is gewijzigd.

**Voorbeeldmaand (vergoeding € 0,25):**

| Rit | Km enkel | Heen en terug | Km | Bedrag |
|---|---|---|---|---|
| Thuis – Hengelo | 23,4 | ja | 46,8 | € 11,70 |
| Thuis – Zwolle | 10,1 | nee | 10,1 | € 2,53 (€ 2,525 naar boven) |
| Thuis – Zwolle | 10,1 | nee | 10,1 | € 2,53 |
| **Totaal** | | | **67,0** | **€ 16,76** |

67,0 × € 0,25 zou € 16,75 geven; de regels tellen op tot € 16,76, en dat is het totaal.

Kilometers worden met één decimaal opgeslagen. Een afstand uit de routeplanner, in meters, wordt afgerond op 0,1 km.

**De afstand en de reisduur automatisch bepalen**, zodra van en naar allebei gekozen zijn. De reisduur is die van de snelste route zonder files, per enkele reis:

1. Is de route eerder gereden, in een van beide richtingen, dan de `km_enkel` en de `reisduur_enkel_minuten` van de meest recente rit over die route. Hoofdletters en spaties tellen bij het vergelijken niet mee. Een afstand die de medewerker zelf heeft verbeterd, komt zo vanzelf terug.
2. Anders de snelste route met de auto volgens Google Maps (Routes API), van adres tot adres. Bij een school het adres uit `klanten`; bij alleen een plaatsnaam het midden van die plaats. Voor Thuis het volledige thuisadres, zonder naam: op uitdrukkelijk verzoek van de opdrachtgever een uitzondering op de privacyafspraak in CLAUDE.md, zodat de kilometers van deur tot deur kloppen.
3. Liggen van en naar op hetzelfde punt, is er geen sleutel, of geeft Google geen antwoord, dan vult de medewerker de kilometers en de reistijd zelf in.

De medewerker kan de kilometers altijd aanpassen, en de reistijd met **Afwijkende reistijd**.

---

## 6. Schermen

### 6.1 Inloggen
E-mail + wachtwoord, "wachtwoord vergeten", optioneel TOTP-code. Na inloggen doorsturen op basis van rol.

### 6.2 Medewerker — hoofdscherm (`/afspraken`)

Tweekolomsindeling, minimaal 1280px breed.

**Links — afspraakformulier:**

Het formulier begint met de soort. Die bepaalt of de afspraak op school of anders is (4.5), en daarmee welke velden er verder staan.

| Veld | Type | Opmerking |
|---|---|---|
| Soort afspraak | Keuzelijst | Uit `activiteitsoorten`, in twee groepen: **Op school** en **Anders** |
| Klant | Combobox met zoeken-tijdens-typen | Alleen bij op school. Vanaf 2 tekens zoeken op naam en plaats; knop "nieuwe klant" opent een dialoog |
| Contactpersoon | Keuzelijst | Alleen bij op school. Gefilterd op gekozen klant |
| Naam van de training | Tekst | Verplicht. Bij anders heet dit veld "Omschrijving" |
| Datum | Datumkiezer | dd-mm-jjjj. Bij anders verplicht |
| Aantal uren | Getal | Alleen bij anders. Verplicht, behalve bij een soort die niet meetelt (Niet beschikbaar) |
| Dagdeel | Keuzerondjes | Ochtend / Middag / Hele dag / Anders |
| Anders, namelijk | Tekst | Alleen zichtbaar bij dagdeel "Anders" |
| Datum voorbereiding | Datumkiezer | Alleen bij op school. Standaard gelijk aan datum |
| Afspraken met klant | Tekstvak | Alleen bij op school. Met privacywaarschuwing |
| Notities/memo | Tekstvak | Met privacywaarschuwing |
| Training voltooid | Vinkje | Zet status op `voltooid`. Bij anders heet dit "Gedaan"; ontbreekt bij een soort die niet meetelt |
| **Gegevens opslaan** | Knop | |

Onder het formulier een **live urenberekening** die meteen laat zien: `3,00 op locatie + 3,00 voorbereiding = 6,00 uur`, met de zin dat reistijd meetelt via het tabblad Ritten.

**Rechts — permanente agenda:**
FullCalendar met knoppen voor maand, week en dag. Kleuren per activiteitsoort. Klikken op een afspraak laadt deze in het formulier. Vandaag gemarkeerd. Schoolvakanties met een grijze achtergrond.

Is er een afspraak aangeklikt, dan staan boven de agenda twee knoppen, voor als iets op de verkeerde dag of dubbel is ingepland:

- **Verplaatsen** — vraagt een nieuwe datum. Het dagdeel en de tijden blijven staan; de voorbereiding schuift evenveel dagen mee (stond hij op dezelfde dag, dan op de nieuwe dag). De status verandert niet. Dit is iets anders dan de status `verzet` (5.5): verplaatsen verbetert de datum van dezelfde afspraak.
- **Verwijderen** — na een controlevraag. Staat de training als gedaan afgevinkt, dan zegt de vraag erbij dat hij ook uit Trainingen gedaan (6.6) verdwijnt. De knop Verwijderen onder het formulier stelt dezelfde vraag.

Alleen de medewerker zelf verplaatst en verwijdert; de agenda medewerkers in Beheer blijft alleen om te bekijken.

**Boven — knoppenbalk:**
`Afspraken` · `Overzicht` · `Klanten` · `Mijn uren` · `Ritten` · (bij beheerder) `Beheer`

### 6.3 Overzicht (`/overzicht`)

Chronologische tabel: datum · klant · plaats · soort · titel · uren · status.
Filters op periode, klant, soort en status. Sorteerbaar. Exporteren naar Excel en PDF.

Bij afspraken 'anders' blijven klant en plaats leeg. Bij een soort die niet meetelt (Niet beschikbaar) staat "telt niet mee" in plaats van uren. In de Excel-export staan zelf ingevulde uren in een eigen kolom, naast op locatie en voorbereiding. Reistijd staat niet per afspraak; die staat bij de ritten (6.7).

### 6.4 Klanten (`/klanten`)

Zoekveld dat aanvult tijdens typen. Gekozen klant toont een kaart met:

- Schoolgegevens en adres
- Alle contactpersonen
- **Ingeplande trainingen** (toekomstig, status `gepland`)
- **Uitgevoerde trainingen** (status `voltooid`, aflopend op datum)
- Alle notities en afspraken uit eerdere bezoeken, chronologisch
- Reistijd en afstand vanaf de standplaats

### 6.5 Mijn uren (`/mijn-uren`)

Voor de medewerker: eigen uren per week, maand en jaar. Voortgangsbalk richting de jaarnorm. Mogelijkheid om handmatige urenregels toe te voegen (administratie, overleg, scholing).

### 6.6 Beheer (`/beheer`)

Alleen voor `beheerder`:

- **Trainingen gedaan** — een blok dat in- en uitklapt, standaard dicht; dicht toont het hoeveel trainingen nog te factureren zijn en hoeveel er nieuw zijn voor de weekmail. Open: per medewerker de afspraken op school met status `voltooid`, de nieuwste bovenaan. Ook wat al was afgevinkt voordat dit blok bestond. Per regel: datum, school met plaats, titel met soort, en het vinkje **Factuur verstuurd**, met altijd **Ja** ernaast en de datum waarop het is gezet (4.12). Twee tabbladen: **Nog te factureren** en **Factuur verstuurd**. Aanvinken zet een training in het tweede tabblad, uitvinken terug in het eerste. Wat in de volgende weekmail komt, heeft het label **Nieuw**. Alleen de beheerder ziet en zet het vinkje.
- **Agenda medewerkers** (`/beheer/agenda`) — één FullCalendar met de afspraken van alle medewerkers, elke medewerker in een eigen kleur en per medewerker aan en uit te zetten. Klikken op een afspraak toont de details ernaast. Alleen bekijken: wijzigen doet de medewerker zelf, in de eigen agenda.
- **Verblijfskosten** — een blok dat in- en uitklapt, standaard dicht; dicht toont het het bedrag dat nog te betalen is. Open: per medewerker de gedeclareerde verblijfskosten (4.14), de nieuwste bovenaan, in de tabbladen **Nog te betalen** en **Betaald**. Per regel datum, omschrijving, doel en bedrag, en het vinkje **Betaald** met altijd **Ja** ernaast en de datum waarop het is gezet. Daarna kan de medewerker de declaratie niet meer wijzigen of verwijderen.
- **Weekmail** — elke maandag vanaf 08:00 Nederlandse tijd een mail naar het adres in de serverinstelling `WEEKMAIL_AAN`, met per medewerker de trainingen die sinds de vorige weekmail als gedaan zijn afgevinkt en waarvan de factuur nog niet is verstuurd: datum, school met plaats en titel. De eerste weekmail bevat alles wat al was afgevinkt. Er staat geen link in: de beheerder logt zelf in, en spamfilters weigeren mail met een link naar vercel.app. Is er niets nieuws, dan gaat de mail toch, met die mededeling. De knop **Nu versturen** stuurt dezelfde mail meteen. In Beheer staat wanneer de laatste weekmail ging. De mail gaat via de mailserver van het eigen domein (3), niet via een aparte maildienst.
  - *Tijdstip en herhalen:* Vercel roept het adres op maandag en dinsdag zes keer aan, om 06:00, 07:00, 08:00, 10:00, 13:00 en 16:00 UTC. De eerste aanroep vanaf maandag 08:00 Nederlandse tijd verstuurt de mail; een aanroep daarvoor doet niets. Zo klopt het in zomer- en wintertijd. Lukt het niet, dan probeert de volgende aanroep het opnieuw, tot en met dinsdag, net zolang tot de mailserver de mail aanneemt. Daarna doen de aanroepen van die week niets meer. Op het gratis Vercel-abonnement komt een aanroep ergens binnen het uur.
  - *Met de knop:* heeft de beheerder vanaf maandag 08:00 zelf op **Nu versturen** gedrukt, dan telt dat als de weekmail van die week, en gaat de automatische niet meer.
  - *Pogingen:* in Beheer staan de automatische pogingen van de laatste week, met tijdstip en uitkomst in gewone taal (4.13). Is er na maandag 10:00 nog geen enkele aanroep geweest, dan staat er een waarschuwing om in Vercel bij de vaste aanroepen (Cron Jobs) te kijken.
- **Medewerkers** — profielen aanmaken, uitnodigen per e-mail, contract met uren per week en ingangsdatum vastleggen
- **Urenverantwoording** — per medewerker en per periode: gepland versus gerealiseerd, saldo ten opzichte van de norm, uitsplitsing per categorie, grafiek met normlijn en werkelijke lijn
- **Soorten afspraken** — per soort instellen of de uren vastliggen (op school: uren op locatie en voorbereiding) of dat de medewerker ze zelf invult (anders: onder welke urencategorie ze vallen en of ze meetellen als werktijd)
- **Niet-inzetbare dagen** — schoolvakanties en feestdagen per jaar invoeren
- **Ritten** — per ritmaand (van de 16e tot en met de 15e, 6.7) per medewerker het aantal ritten, de kilometers en het bedrag, met een totaalregel. Per medewerker **Bekijken** (het tabblad Ritten van die medewerker, waar ook afdrukken kan) en **Excel** (6.7)
- **Instellingen** — eigen reistijd per dag, kilometervergoeding (aan te passen; geldt voor nieuwe ritten), afronding
- **Wijzigingslog** — alleen lezen
- **Export** — Excel en PDF per periode

### 6.7 Ritten (`/ritten`)

Tweekolomsindeling, net als het hoofdscherm. Zo eenvoudig dat iedereen het kan invullen.

**Links — thuisadres:** straat en huisnummer, postcode en woonplaats. De medewerker stelt dit zelf in; het staat in de standplaatsvelden van `profielen` (4.1). Voor de afstand gaat het, zonder naam, naar Google Maps (5.7); dat staat er ook bij.

**Links — nieuwe rit:**

| Veld | Type | Opmerking |
|---|---|---|
| Datum | Datumkiezer | dd-mm-jjjj, standaard vandaag |
| Doel van de rit | Tekst | Verplicht. Met privacywaarschuwing |
| Van | Keuzelijst met zoeken | Thuis bovenaan; daaronder de eerder gebruikte plaatsen en adressen, de vaakst gebruikte eerst. Tijdens het typen: scholen uit `klanten` met hun adres, Nederlandse woonplaatsen uit de PDOK Locatieserver (met de provincie erbij als een naam vaker voorkomt) en, zodra er een huisnummer in staat, adressen uit PDOK. Iets anders kan zoals getypt. Bij een nieuwe rit staat hier al Thuis |
| Naar | Keuzelijst met zoeken | Idem |
| Adres bij Van en bij Naar | Vier velden: Postcode, Huisnummer, Straat, Plaats | Onder de keuzelijst. Na postcode en huisnummer vult de app straat en plaats in uit de PDOK Locatieserver, zoals bij een webwinkel. Bij Thuis en bij een school staan de velden vast ingevuld; **Ander adres invullen** maakt ze leeg. Een adres over de grens kan met straat, huisnummer en plaats. In de rit komt één regel: "Schoolweg 5, 5678 CD Hengelo" |
| Vice versa (heen en terug) | Vinkje | De kilometers tellen dubbel |
| Kilometers (enkele reis) | Getal | Vult zich vanzelf (5.7), aanpasbaar |
| Reistijd | Tekst, met een knop | Vult zich vanzelf (5.7): de reisduur zonder files, bij vice versa heen en terug samen. De knop **Afwijkende reistijd** opent twee velden, uren en minuten, voor de werkelijke reistijd van de hele rit, bijvoorbeeld bij files of een omleiding; geen verantwoording nodig. **Berekende reistijd gebruiken** zet hem terug. Is er geen berekende reisduur, dan staan de velden meteen open en is de reistijd verplicht |
| **Rit opslaan** | Knop | |

Onder het formulier staat meteen het totaal: `46,8 km · € 11,70 · reistijd 1u30`.

**Ritmaand.** De ritten en verblijfskosten worden elke maand gedeclareerd en na de 15e uitbetaald. Een maand loopt op dit tabblad daarom van de 16e van de vorige maand tot en met de 15e, en heet naar de maand waarin hij eindigt: *januari 2027* is 16-12-2026 t/m 15-01-2027. Tot en met november 2026 eindigde een ritmaand op de 20e; *november 2026* (21-10-2026 t/m 20-11-2026) is zo uitbetaald en blijft zo staan. De overgangsmaand *december 2026* loopt van 21-11-2026 t/m 15-12-2026, zodat geen rit twee keer wordt uitbetaald. Bij de naam van de maand staan altijd die twee data. Dit geldt voor het overzicht, het afdrukken, de Excel en het ritten-overzicht in Beheer (6.6); de uren (hoofdstuk 5) blijven per kalendermaand en per jaar. De 15e is een vaste instelling in de code (`LAATSTE_DAG_VAN_DE_RITMAAND`), op verzoek van de opdrachtgever: eerst de 20e (november 2026), daarna de 15e voor wat meer ruimte bij het uitbetalen (december 2026).

**Rechts:** de ritten van de gekozen maand, met pijltjes naar de vorige en volgende maand. Per rit: datum, doel, van – naar, km, reistijd (met "aangepast" bij een afwijkende reistijd) en bedrag, met wijzigen en verwijderen (na bevestiging). Ook ritten uit het verleden zijn te wijzigen, dus ook hun reistijd. Onderaan het totaal aantal km, het totaalbedrag, de totale reistijd en het deel daarvan dat als werktijd telt (na de eigen tijd per dag, 5.2).

**Verblijfskosten** (4.14), zoals een hotel: links onder de rit een tweede formulier met Datum, Omschrijving, Bedrag en Doel (met privacywaarschuwing), en de zin *"Stuur een kopie van de bon per mail naar …"* met het adres uit `WEEKMAIL_AAN`. Rechts onder de ritten de verblijfskosten van de gekozen maand: datum, omschrijving, doel, bedrag en of ze betaald zijn, met een totaal. Zolang een declaratie niet betaald is, kan de medewerker hem wijzigen en verwijderen (na bevestiging). Afdrukken neemt ze mee; in de Excel staan ze op een eigen blad.

**Ritten zonder reistijd**, bijvoorbeeld van vóór de reistijd bij de ritten kwam: het tabblad meldt hoeveel het er zijn, met de knop **Reistijden aanvullen**. Die bepaalt de reisduur van die ritten zoals bij een nieuwe rit (5.7). Wat niet lukt, vult de medewerker zelf in met **Afwijkende reistijd**.

Twee knoppen voor de gekozen maand, op elk moment, ook halverwege de maand:

- **Afdrukken** — het maandoverzicht op papier, met een kop: naam, maand met de periode (16e t/m 15e), thuisadres, vergoeding en de datum van afdrukken. Via het afdrukvenster ook als PDF te bewaren.
- **Excel downloaden** — één blad met een kop (periode, naam, thuisadres, vergoeding, datum), de kolommen Datum · Doel van de rit · Van · Naar · Heen en terug · Km enkele reis · Km totaal · Vergoeding per km · Bedrag · Reistijd (uren) · Reistijd aangepast, en een totaalregel. Onder de totaalregel de reistijd van de maand: totaal, eigen tijd en wat als werktijd telt. Getallen als getal met Nederlandse opmaak; ingesteld op A4 liggend, één pagina breed.

**Beheerder:** kiest bovenaan van welke medewerker hij de ritten bekijkt, afdrukt en downloadt. Wijzigen doet de medewerker zelf, net als bij de afspraken.

---

## 7. Beveiliging

### Row Level Security

Op elke tabel RLS aanzetten. Basisregels:

| Tabel | Medewerker | Beheerder |
|---|---|---|
| `profielen` | alleen eigen rij lezen en beperkt bijwerken | alles |
| `contracten` | alleen eigen rij lezen | alles |
| `klanten` | lezen en schrijven | alles |
| `contactpersonen` | lezen en schrijven | alles |
| `afspraken` | alleen waar `medewerker_id` = eigen profiel | alles |
| `urenregels` | alleen waar `medewerker_id` = eigen profiel | alles |
| `ritten` | alleen waar `medewerker_id` = eigen profiel | alles |
| `verstuurde_facturen` | geen toegang | alles |
| `verblijfskosten` | eigen lezen; toevoegen, wijzigen en verwijderen zolang niet betaald; niet zelf op betaald zetten | alles |
| `weekmails`, `weekmail_trainingen` | geen toegang | alles |
| `weekmail_pogingen` | geen toegang | alleen lezen; schrijven doet alleen de server |
| `activiteitsoorten` | alleen lezen | alles |
| `niet_inzetbare_dagen` | alleen lezen | alles |
| `instellingen` | alleen lezen | alles |
| `wijzigingslog` | geen toegang | alleen lezen |

Rol bepalen via een `security definer`-functie die `rol` uit `profielen` haalt op basis van `auth.uid()`. Rol nooit uit een JWT-claim halen die de client kan beïnvloeden.

### Overig

- Wachtwoord minimaal 12 tekens
- TOTP verplicht voor `beheerder`
- Sessieduur maximaal 12 uur
- Alle schrijfacties via server actions, nooit rechtstreeks vanuit de browser met de service-key
- De `service_role`-sleutel staat uitsluitend in serveromgevingsvariabelen, nooit in `NEXT_PUBLIC_*`. Hij wordt alleen gebruikt om medewerkers uit te nodigen en voor de weekmail, die zonder ingelogde gebruiker draait. Het adres van de weekmail weigert elk verzoek zonder het geheim uit `CRON_SECRET`
- HTTPS en HSTS afdwingen

---

## 8. Fasering

| Fase | Inhoud | Klaar als |
|---|---|---|
| **1** | Project opzetten, database, auth, RLS, rollen, nachtelijke back-up naar HiDrive | Je kunt inloggen en ziet een leeg dashboard |
| **2** | Klanten, contactpersonen, afspraakformulier, urenberekening per afspraak | Een training is vast te leggen |
| **3** | Agenda naast het formulier, chronologisch overzicht, klantkaart | Het hoofdscherm werkt zoals in 6.2 |
| **4** | Beheerdersportaal, contracten, urenverantwoording, jaarnormsaldo, export | De uren zijn te verantwoorden |
| **5** | Niet-inzetbare dagen, handmatige urenregels, eventueel automatische routeberekening | De urentotalen kloppen volledig |
| **6** | Domein koppelen, TOTP aan, betaalde tiers, AVG-documenten, echte gegevens invoeren | Live |
| Later | Verlof en ziekte (alleen indien nodig), onkostendeclaratie | |

**Na elke fase:** commit, en laat de tests van hoofdstuk 5 draaien.

---

## 9. Testen

Verplichte geautomatiseerde tests vóór fase 4 als afgerond geldt:

1. Alle reistijd-testgevallen uit 5.2, uit de ritten
2. De vier dagvoorbeelden uit 5.3
3. Alle werktijdfactor-combinaties uit 5.4
4. De statusmatrix uit 5.5 — elk van de vier statussen, met en zonder `voorbereiding_gedaan`
5. Berekening naar rato bij een indiensttreding op 1 maart, 1 juli en 1 oktober
6. Een jaar waarin een schoolvakantie op een feestdag valt (mag niet dubbel worden afgetrokken)
7. **Autorisatietest:** medewerker A mag op geen enkele manier bij de afspraken of uren van medewerker B
8. Afspraken 'anders' (5.1 en 5.3): zelf ingevulde uren tellen mee zonder voorbereiding en reistijd; Niet beschikbaar telt nergens mee, ook niet in de waarschuwing bij meer dan 12 uur
9. Ritten (5.7): de km bij heen en terug, het bedrag per rit op centen, de voorbeeldmaand, en het terugvinden van een eerder gereden route in beide richtingen. De autorisatietest uit punt 7 geldt ook voor ritten
10. Trainingen gedaan en weekmail (6.6): alleen afspraken op school met status `voltooid`, ook eerder afgevinkte; de weekmail bevat alleen wat nog niet gemeld is en nog geen verstuurde factuur heeft, en gaat vanaf maandag 08:00 Nederlandse tijd, in zomer- en wintertijd. Mislukt hij, dan volgt een nieuwe poging tot en met dinsdag, en nooit meer dan één automatische mail per week. Een mail met de knop vanaf maandag 08:00 telt als de weekmail van die week. Een medewerker kan het factuurvinkje niet zien of zetten
11. Verblijfskosten (6.6 en 6.7): het totaal op hele centen, een bedrag met hooguit twee decimalen, en de autorisatie: een medewerker ziet alleen de eigen declaraties, zet ze niet zelf op betaald, en wijzigt of verwijdert ze niet meer zodra ze betaald zijn

---

## 10. Wat expliciet niet in versie 1 zit

- Verlof-, ziekte- en feestdagregistratie
- Onkostendeclaratie. De rittenregistratie met kilometervergoeding en de verblijfskosten zitten er wél in (6.7)
- Facturatie aan scholen. Het vinkje **Factuur verstuurd** (6.6) zit er wél in: dat legt alleen vast dát er een factuur is gestuurd
- Mobiele app of telefooninvoer
- Koppeling met Outlook of Google Agenda
- Meerdere organisaties in één installatie

Komt er een verzoek dat hier onder valt: op de "later"-lijst, niet erbij bouwen.
