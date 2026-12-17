# Van prototype naar echt portaal

Dit is de lijst met wat er moet gebeuren om het portaal in gebruik te nemen,
en wie wat doet.

---

## Waar het om draait

Het portaal bewaart zijn gegevens in Supabase en zit achter een inlog. Die twee
komen uit hetzelfde onderdeel, dus één keer inrichten regelt allebei.

De inrichting kan ik niet voor je doen — daar is jouw account voor nodig. Reken
op ongeveer twintig minuten voor stap 1 tot en met 4.

---

## Stap 1 — Supabase-project aanmaken (jij, ±10 minuten)

Supabase kent twee niveaus: een **organisatie** (je bedrijf) en daarbinnen een
of meer **projecten** (de databases zelf). Bij een nieuw account maak je eerst
de organisatie aan, daarna pas het project.

1. Ga naar [supabase.com](https://supabase.com) en maak een account. Het gratis
   pakket is ruim voldoende om te beginnen.
2. **Create an organization.** Dit is nog niet het project.
   - **Name:** `De Kleuterspecialist`
   - **Type:** kies wat past; bij een eenmanszaak voldoet `Personal` of
     `Company` prima. Dit heeft geen gevolgen voor de werking.
   - **Plan:** `Free`
   Klik daarna op **Create organization**.
3. Nu verschijnt het scherm voor het project. Vul in:
   - **Name:** `kleuterspecialist-prod`
   - **Database Password:** laat Supabase er een genereren en **bewaar die in
     je wachtwoordmanager**. Je hebt hem later nodig en hij is niet opnieuw op
     te vragen.
   - **Region:** **Central EU (Frankfurt)**. Dit is belangrijk: je slaat
     arbeidsgegevens op, die horen binnen de EU te blijven.
4. Klik **Create new project** en wacht tot hij klaar is. Dat duurt een paar
   minuten.

Maak daarnaast hetzelfde aan met de naam `kleuterspecialist-dev`. Dat is je
oefenomgeving, waar je zonder risico dingen kunt proberen. Niet verplicht, wel
verstandig.

---

## Stap 2 — De database inrichten (jij, ±5 minuten)

De opbouw van de database staat al klaar in `supabase/migrations/`. Die moet
één keer worden uitgevoerd.

**De makkelijkste weg, zonder installatie:**

1. Open het bestand **`supabase/volledig-schema.sql`** uit deze repository.
2. Selecteer alles (Ctrl+A) en kopieer het (Ctrl+C).
3. Open je project in Supabase en klik links op **SQL Editor**.
4. Plak alles in het venster en klik rechtsonder op **Run**.

Je hoort onderin `Success. No rows returned` te zien. Dat is goed: het bouwt
tabellen, die geven zelf niets terug.

**Voor later, als je met de opdrachtregel werkt:** de losse migraties staan in
`supabase/migrations/` en gaan met `npx supabase db push`. Gebruik óf het
volledige bestand, óf de losse migraties — niet allebei.

---

## Stap 3 — De sleutels aan Vercel geven (jij, ±5 minuten)

In Supabase staan de URL en de sleutels op **twee verschillende pagina's**.
Klik linksonder op **Project Settings** (het tandwiel).

1. **Project URL** — te vinden onder **Data API**. Ziet eruit als
   `https://abcdefghijklm.supabase.co`.

   Kun je hem niet vinden, lees hem dan af uit de adresbalk. Die ziet eruit als
   `supabase.com/dashboard/project/abcdefghijklm`; het stuk na `/project/` is je
   projectcode, en de Project URL is die code met `https://` ervoor en
   `.supabase.co` erachter.

2. **De sleutels** — te vinden onder **API Keys**. Supabase is ze aan het
   hernoemen, dus je ziet één van deze twee:

   | Waarvoor | Oude naam | Nieuwe naam |
   |---|---|---|
   | publiek | `anon` `public` | **Publishable key** (`sb_publishable_…`) |
   | geheim | `service_role` | **Secret key** (`sb_secret_…`) |

   De geheime zit verborgen achter een oogje of een knop **Reveal**.

3. In Vercel: open je project → **Settings** → **Environment Variables**. Voeg
   toe, en vink bij elk alle drie de omgevingen aan (Production, Preview,
   Development):

   | Naam | Waarde | Soort |
   |---|---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | de Project URL | Config |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | de publieke sleutel | Config |
   | `SUPABASE_SERVICE_ROLE_KEY` | de geheime sleutel | **Secret** |

   Vercel vraagt per variabele om een soort. `Secret` (soms `Sensitive`)
   betekent dat de waarde na opslaan is versleuteld en door niemand meer is
   terug te lezen, ook niet door jou. Dat hoort bij de geheime sleutel. De
   eerste twee worden in de website meegebakken en zijn dus sowieso openbaar;
   die als `Secret` markeren geeft alleen een vals gevoel van veiligheid en
   maakt ze lastiger te controleren.

   Raak je de geheime sleutel kwijt, dan is dat geen ramp: in Supabase maak je
   er een nieuwe aan.

**Let op: omgevingsvariabelen gaan pas mee bij een nieuwe bouw.** Vercel bakt ze
erin op het moment dat de website wordt gebouwd. Voeg je ze achteraf toe, dan
moet er daarna nog één keer opnieuw gebouwd worden, anders draait de website
nog met de oude (lege) waarden.

**Over de geheime sleutel.** Die geeft volledige toegang tot alle gegevens en
omzeilt alle beveiligingsregels. Zet hem **alleen** in Vercel, plak hem nooit in
een chat, een e-mail of een bestand in de repository. De publieke sleutel is wel
veilig om te delen — die is bedoeld om in de browser te staan en geeft op
zichzelf nergens toegang toe; de beveiligingsregels in de database doen dat werk.

---

## Stap 3b — Vercel de juiste tak laten publiceren (jij, ±2 minuten)

Vercel maakt twee soorten websites van dezelfde code:

| Soort | Adres | Waarvoor |
|---|---|---|
| **Production** | `portaal-de-kleuterspecialist.vercel.app` | het echte portaal |
| **Preview** | een lang adres met `-git-` erin | een proefversie per wijziging |

Welke van de twee je krijgt, hangt af van de **tak** (branch) waar de code op
staat. Vercel publiceert standaard de tak `main` als productie. Al het werk aan
dit portaal staat op de tak `claude/kleuterspecialist-portaal-prototype-9roj7p`,
en zolang Vercel die niet als productietak kent, komt elke verbetering alléén op
een preview-adres terecht — het echte adres blijft dan op de oudste versie
staan.

Zo zet je dat goed:

1. Open je project in Vercel → **Settings**. Waar de instelling staat, hangt af
   van hoe oud je scherm is:
   - nieuwere schermen: **Environments** → **Production** → **Branch Tracking**
   - oudere schermen: **Git** → **Production Branch**
2. Er staat `main`. Zet die op
   `claude/kleuterspecialist-portaal-prototype-9roj7p` en sla op.
3. Vanaf dan wordt elke wijziging die wordt doorgestuurd, vanzelf op het echte
   adres gezet. Een wijziging die er al vóór deze instelling was, komt er niet
   met terugwerkende kracht op: die publiceer je één keer handmatig via
   **Deployments** → de bovenste regel → het knopje **⋯** → **Promote to
   Production**.

Kun je de instelling niet vinden, dan is die laatste weg — **Promote to
Production** — op zichzelf ook genoeg. Alleen moet je hem dan na elke wijziging
opnieuw gebruiken.

**Zie je nog steeds de oude versie?** Kijk dan in **Deployments** naar de
bovenste regel. Staat daar het label `Production` bij, en klopt de omschrijving
met de laatste wijziging? Zo niet, dan kijk je naar een preview en staat de
productietak nog verkeerd.

---

## Stap 4 — Je eerste inlogaccount (jij, ±3 minuten)

De koppeling met Supabase en het inlogscherm zijn gebouwd. Wat nog ontbreekt is
een account om mee in te loggen.

**Doe dit in deze volgorde**, anders krijgt je account geen profiel:

1. **Eerst de laatste migratie draaien.** Open in de SQL Editor het bestand
   `supabase/migrations/20260914120000_profiel_bij_inlog.sql`, plak het en klik
   **Run**. Dit zorgt dat er automatisch een profiel bij een nieuw account
   wordt aangemaakt. Zonder dat log je in en zie je een foutmelding.
2. **Daarna het account aanmaken.** Ga in Supabase naar **Authentication** →
   **Users** → **Add user** → **Create new user**. Vul je e-mailadres en een
   wachtwoord van minstens twaalf tekens in, en zet **Auto Confirm User** aan.

De eerste die op deze manier wordt aangemaakt krijgt automatisch de rol
**beheerder**; iedereen daarna wordt medewerker.

Ga daarna naar je portaal. Je komt op het inlogscherm en kunt naar binnen.

**Ben je te vroeg geweest** en bestaat het account al zonder profiel? Draai dan
alsnog de migratie en voer dit uit in de SQL Editor:

```sql
insert into public.profielen (auth_gebruiker_id, voornaam, achternaam, email, rol)
select id, split_part(email, '@', 1), '', email, 'beheerder'
from auth.users
where id not in (select auth_gebruiker_id from public.profielen where auth_gebruiker_id is not null);
```

### Wat er nog niet is

- **Tweestapsverificatie** voor de beheerder (SPEC.md hoofdstuk 7).

### Wat wél werkt

Row Level Security doet het beveiligingswerk in de database zelf: een
medewerker kan alleen bij de eigen afspraken en uren, ook als iemand de app zou
proberen te omzeilen. De rol komt uit `profielen` en nooit uit iets dat de
browser kan zetten.

---

## Stap 4b — Medewerkers kunnen uitnodigen (jij, ±5 minuten)

In het beheerdersportaal maak je een medewerker aan. Daarna zijn er twee
knoppen in de kolom **Inlog**:

- **Link** maakt een eenmalige link die je zelf doorstuurt, via WhatsApp of je
  eigen mail. Werkt zonder e-mailinstellingen in Supabase; begin hiermee.
- **Mail** laat Supabase de uitnodiging versturen. Daarvoor is een eigen
  afzender nodig (punt 4 hieronder).

Beide komen uit op `/instellen`, waar de medewerker zelf een wachtwoord kiest.
Daarvoor moeten deze dingen kloppen:

0. **De migratie van 25 september is gedraaid.** Zonder die migratie weigert de
   database elk nieuw account voor een medewerker die je vooraf hebt
   aangemaakt. De knop meldt dan "Database error saving new user". Open
   `supabase/migrations/20260925090000_profielbewaking_alleen_voor_gebruikers.sql`
   op GitHub, kopieer het met **Copy raw file**, en draai het in de SQL Editor
   van Supabase via **+ New query** → plakken → **Run**. Je hoort
   `Success. No rows returned` te zien. Eén keer doen is genoeg.

1. **De geheime sleutel staat in Vercel.** Zonder `SUPABASE_SERVICE_ROLE_KEY`
   kan het portaal geen accounts aanmaken; je krijgt dan een melding die dat
   zegt.

   Ophalen: Supabase → **Project Settings** (tandwiel) → **API Keys** → de
   regel `service_role`, in nieuwere schermen **Secret key** (`sb_secret_…`).
   Hij zit achter een oogje of een knop **Reveal**.

   Wegzetten: Vercel → **Settings** → **Environment Variables** → naam
   `SUPABASE_SERVICE_ROLE_KEY`, alle drie de omgevingen aanvinken, soort
   **Sensitive**. Daarna **Deployments** → bovenste regel → **⋯** →
   **Redeploy**, want een variabele gaat pas mee bij een nieuwe bouw.

2. **Supabase weet waar het portaal staat.** Ga naar **Authentication** →
   **URL Configuration**:
   - **Site URL:** `https://portaal-de-kleuterspecialist.vercel.app` — hier
     staat bij een nieuw project `http://localhost:3000`.
   - **Redirect URLs:** klik **Add URL** en voeg
     `https://portaal-de-kleuterspecialist.vercel.app/**` toe. De twee
     sterretjes horen erbij; die staan voor alles wat erachter komt.

   Staat dat er niet in, dan weigert Supabase de link uit de e-mail. Krijg je
   later een eigen webadres (stap 6), zet dat er dan ook bij.

3. **Alleen voor de knop Mail: er is een afzender voor e-mail.** Supabase verstuurt standaard zelf mail,
   maar dat is bedoeld om mee te proberen: een paar berichten per uur, en niet
   altijd betrouwbaar bezorgd. Voor echt gebruik zet je bij **Authentication**
   → **Emails** → **SMTP Settings** je eigen afzender aan, bijvoorbeeld die van
   Strato.

**Bestaat het account al**, bijvoorbeeld omdat je het met de hand hebt
aangemaakt? Dan koppelen **Link** en **Mail** dat bestaande account aan het
profiel. **Link** geeft je daarna meteen een herstellink om door te sturen.

**Klik een link niet zelf aan om hem te proberen.** Hij werkt één keer, en wie
hem opent, kiest het wachtwoord.

**Een link is standaard één uur geldig**, en een nieuwe link maakt de vorige
ongeldig. Stuur hem dus meteen door. Wil je de medewerker meer tijd geven, zet
dan in Supabase bij **Authentication** → **Sign In / Providers** → **Email** de
**Email OTP Expiration** op `86400` (een dag, het maximum). Dat geldt voor
uitnodigingen en herstellinks allebei. Langer kan het niet, en dat is ook
verstandig: hoe langer een link geldig is, hoe langer hij te misbruiken is als
hij in verkeerde handen valt.

Werkt een link niet, dan staat onderaan het scherm een regel **Technische
melding**. Die zegt of hij verlopen of opgebruikt was (`otp_expired`), of dat
Supabase niet antwoordde.

**Wachtwoordlengte.** Zet bij **Authentication** → **Policies** de minimale
lengte op **12 tekens** (SPEC.md hoofdstuk 7). Het portaal vraagt er zelf ook
om, maar de database hoort de grens te bewaken.

---

## Stap 4c — De wekker (gaat vanzelf)

Een gratis Supabase-project gaat na zeven dagen zonder gebruik in de
pauzestand; dan lukt inloggen niet tot je het in het dashboard weer aanzet. Om
dat te voorkomen roept Vercel elke ochtend rond 06:00 (UTC) het adres
`/api/wekker` aan. Dat stelt de database één lege vraag — genoeg om als
gebruik te tellen. Het staat in `vercel.json` en kost niets extra.

Controleren: Vercel → je project → **Settings** → **Cron Jobs**. Daar hoort
`/api/wekker` te staan, met onder **View Logs** een regel per dag.

**Optioneel, voor extra afscherming:** voeg in Vercel de omgevingsvariabele
`CRON_SECRET` toe, met een lange willekeurige tekst als waarde, soort
**Sensitive**. Vercel stuurt die dan mee, en het adres weigert ieder ander.
Zonder die variabele is het adres open, maar het geeft niets terug en doet
niets dan die ene lege vraag.

**Slaapt het project al**, dan maakt de wekker het niet meer wakker. Dat blijft
de knop **Restore** in het Supabase-dashboard.

---

## Stap 4d — Rittenregistratie (jij, ±15 minuten)

Het tabblad **Ritten** heeft twee dingen nodig. Het eerste is verplicht, het
tweede maakt het makkelijker.

### 1. De SQL voor de ritten (±2 minuten)

1. Open `supabase/migrations/20261005120000_ritten.sql` op GitHub en kopieer
   het met **Copy raw file**.
2. Supabase → **SQL Editor** → **+ New query**. Plak het in dat lege venster,
   niet onder een oude tekst: dan draait die mee en mislukt alles.
3. Klik op **Run**. Onderin hoort `Success. No rows returned` te staan. Twee
   keer draaien kan geen kwaad.

Dit maakt de tabel voor de ritten, met dezelfde beveiliging als de uren:
iedereen ziet alleen de eigen ritten, de beheerder alles. De
kilometervergoeding wordt € 0,25 als die nog leeg was; aanpassen kan daarna bij
**Beheer → Instellingen**. Opnieuw publiceren is niet nodig.

### 2. De Google Maps-sleutel, voor het uitrekenen van de kilometers (±10 minuten)

Zonder sleutel werkt het tabblad ook. De medewerker vult de kilometers dan zelf
in, en de app onthoudt ze per route.

1. Ga naar **console.cloud.google.com** en log in met een Google-account.
2. Maak bovenin een **nieuw project** aan, bijvoorbeeld
   "Portaal De Kleuterspecialist".
3. **Facturering koppelen.** Google vraagt om een betaalmethode, ook als je
   binnen het gratis gebruik blijft. Elke maand zijn duizenden afstanden
   gratis; het portaal vraagt er hooguit enkele tientallen, want een route die
   al eens is gereden komt uit het geheugen van de app. Zet voor de zekerheid
   bij **Billing** → **Budgets & alerts** een budget van € 1 met een
   mailwaarschuwing.
4. Zet de **Routes API** aan: menu **APIs & Services** → **Library** → zoek
   "Routes API" → **Enable**.
5. Maak de sleutel: **APIs & Services** → **Credentials** → **Create
   credentials** → **API key**. Kopieer hem.
6. Beperk de sleutel: klik erop, kies bij **API restrictions** voor **Restrict
   key**, vink alleen **Routes API** aan en klik op **Save**. Laat
   **Application restrictions** op **None** staan: de vraag komt van de server
   van Vercel, niet van een vaste website of telefoon.
7. In Vercel: **Settings** → **Environment Variables** → naam
   `GOOGLE_MAPS_API_KEY`, de sleutel als waarde, soort **Sensitive**, alle
   drie de omgevingen aanvinken. Zet er nooit `NEXT_PUBLIC_` voor: dan komt de
   sleutel in de browser terecht en kan iedereen hem op jouw rekening
   gebruiken.
8. **Deployments** → bovenste regel → **⋯** → **Redeploy**, want een variabele
   gaat pas mee bij een nieuwe bouw.

**Controleren:** log in als beheerder en open `/diagnose`. Bij **Google
Maps-sleutel (kilometers)** hoort een vinkje te staan, met een proefrit van
Enschede naar Hengelo. Staat er een kruisje met "Google weigert hem", dan staat
de Routes API meestal nog niet aan (punt 4), of is de sleutel beperkt tot een
andere API (punt 6).

**Privacy.** Naar Google gaan adressen en plaatsnamen, nooit een naam. Voor
Thuis is dat het volledige thuisadres van de medewerker: zo heb je het
gekozen, zodat de kilometers van deur tot deur kloppen. Het is de enige
uitzondering op de privacyafspraak in CLAUDE.md. Vertel het de medewerker, en
zet in je AVG-administratie dat haar thuisadres hiervoor naar Google gaat. De
vraag komt van de server, niet uit haar browser. De plaatsen en adressen die
de app tijdens het typen voorstelt, komen van PDOK, de dienst van de
Nederlandse overheid, en lopen ook via de server.

---

## Stap 4e — Trainingen gedaan, factuurvinkje en weekmail (jij, ±15 minuten)

### 1. De SQL (±2 minuten)

1. Open `supabase/migrations/20261026090000_trainingen_gedaan_en_weekmail.sql`
   op GitHub en kopieer het met **Copy raw file**.
2. Supabase → **SQL Editor** → **+ New query**. Plak het in dat lege venster.
3. Klik op **Run**. Onderin hoort `Success. No rows returned` te staan. Twee
   keer draaien kan geen kwaad.

Dit maakt de plek voor het vinkje **Factuur verstuurd** en voor de weekmail.
Alleen de beheerder kan erbij; een medewerker ziet het vinkje niet. In
**Beheer** staat daarna bovenaan het blok **Trainingen gedaan**, met alles wat
al als gedaan is afgevinkt. Opnieuw publiceren is niet nodig.

### 2. De weekmail instellen (±10 minuten)

Elke maandag vanaf 08:00 stuurt het portaal een mail met de trainingen die
die week als gedaan zijn afgevinkt, per medewerker. Die mail gaat via een mailbox
van je eigen domein, bij Strato. Zo komt er geen andere partij bij die de namen
van medewerkers en scholen ziet.

1. **Maak bij Strato een aparte mailbox aan**, bijvoorbeeld
   `portaal@dekleuterspecialist.nl`, met een eigen sterk wachtwoord. Dan staat
   het wachtwoord van je eigen mailbox nergens anders dan bij Strato. Kan dat
   niet, dan gaat het ook met een bestaande mailbox.
2. **Vercel** → **Settings** → **Environment Variables**. Voeg deze toe, alle
   drie de omgevingen aangevinkt:

   | Naam | Waarde | Soort |
   |---|---|---|
   | `SMTP_HOST` | `smtp.strato.de` | gewoon |
   | `SMTP_PORT` | `465` | gewoon |
   | `SMTP_GEBRUIKER` | het volledige mailadres van die mailbox | gewoon |
   | `SMTP_WACHTWOORD` | het wachtwoord van die mailbox | **Sensitive** |
   | `WEEKMAIL_AAN` | het adres waar de weekmail heen moet, je eigen zakelijke adres | gewoon |
   | `CRON_SECRET` | een lange willekeurige tekst, die je nergens hoeft te onthouden | **Sensitive** |

   Zet er nooit `NEXT_PUBLIC_` voor. Typ het wachtwoord alleen in Vercel, niet
   in een chat of mail. Staat `CRON_SECRET` er al (stap 4c), laat hem dan
   staan zoals hij is.
3. **Deployments** → bovenste regel → **⋯** → **Redeploy**, want een
   variabele gaat pas mee bij een nieuwe bouw.

**Controleren:** open `/diagnose`. Bij **Weekmail (maandag vanaf 08:00)** hoort een
vinkje te staan: dan kan het portaal inloggen op de mailserver. Er gaat bij die
controle geen mail. Daarna kun je in **Beheer** → **Trainingen gedaan** op
**Weekmail nu versturen** klikken: de eerste mail bevat alles wat al is
afgevinkt. Wat in een mail stond, krijgt geen label **Nieuw** meer en komt
maandag niet nog een keer.

**Tijdstip.** Vercel rekent in UTC en kent geen zomer- en wintertijd. Daarom
roept Vercel het portaal voor de weekmail op maandag en dinsdag zes keer aan
(`vercel.json`). De eerste aanroep vanaf maandag 08:00 Nederlandse tijd
verstuurt de mail. Lukt dat niet, dan probeert de volgende aanroep het
opnieuw, tot en met dinsdag. Op het gratis abonnement van Vercel komt een
aanroep ergens binnen het uur. Bij **Settings** → **Cron Jobs** staat
`/api/weekmail` zes keer; dat hoort zo. Wat er bij elke aanroep gebeurde,
staat in **Beheer** bij de weekmail (stap 4h).

**Geen link in de mail.** Je logt zelf in. Bovendien weigert het spamfilter
van Strato mail met een link naar vercel.app ("Sending of SPAM is not
permitted! (B-URL)").

**Privacy.** In de mail staan de namen van de medewerkers en van de scholen,
met datum en titel van de training. Geen notities, geen leerlinggegevens. Zet
in je AVG-administratie dat dit per mail via Strato gaat.

---

## Stap 4f — Reistijd uit de ritten (jij, ±5 minuten)

De reistijd telt niet meer mee via de afspraken, maar via de ritten. Bij elke
rit rekent het portaal de reistijd zonder files uit; met **Afwijkende
reistijd** vult de medewerker de werkelijke reistijd in. Per dag gaat er een
uur eigen tijd per enkele reis af, met hooguit 2 uur per dag (SPEC.md 5.2).

### 1. De SQL (±2 minuten)

1. Open `supabase/migrations/20261027090000_reistijd_via_ritten.sql` op
   GitHub en kopieer het met **Copy raw file**.
2. Supabase → **SQL Editor** → **+ New query**. Plak het in dat lege venster.
3. Klik op **Run**. Onderin hoort `Success. No rows returned` te staan. Twee
   keer draaien kan geen kwaad.

Zonder deze stap kan het portaal geen rit opslaan; het meldt dan dat deze stap
nog moet.

### 2. De reistijd van eerdere ritten aanvullen (±1 minuut)

Ritten van vóór deze wijziging hebben nog geen reistijd, en tellen daardoor nog
niet mee voor de uren. Op het tabblad **Ritten** staat dan bovenaan hoeveel het
er zijn, met de knop **Reistijden aanvullen**. Die rekent de reistijd uit met
Google Maps, zoals bij een nieuwe rit. Wat niet lukt, vult de medewerker zelf
in: klik op de rit en kies **Afwijkende reistijd**.

De medewerker doet dit het makkelijkst zelf. Als beheerder kan het ook: kies
bovenaan de medewerker en klik op dezelfde knop.

**Let op:** dit geldt met terugwerkende kracht. Een afspraak telt geen reistijd
meer; alleen een rit doet dat. Ontbreekt er een rit, dan ontbreekt ook die
reistijd in de uren.

---

## Stap 4g — Verblijfskosten (jij, ±2 minuten)

Bij **Ritten** kan de medewerker verblijfskosten declareren, zoals een hotel;
in **Beheer** vink jij aan wanneer het is betaald.

1. Open `supabase/migrations/20261102090000_verblijfskosten.sql` op GitHub en
   kopieer het met **Copy raw file**.
2. Supabase → **SQL Editor** → **+ New query**. Plak het in dat lege venster.
3. Klik op **Run**. Onderin hoort `Success. No rows returned` te staan. Twee
   keer draaien kan geen kwaad.

Daarna staat bij Ritten het formulier **Verblijfskosten declareren**, en in
Beheer het blok **Verblijfskosten**. Opnieuw publiceren is niet nodig. Onder
het formulier staat dat de medewerker een kopie van de bon mailt, naar het
adres in `WEEKMAIL_AAN` (stap 4e).

---

## Stap 4h — Pogingen van de weekmail (jij, ±2 minuten)

Het portaal noteert elke keer dat Vercel het aanroept voor de weekmail, met
het tijdstip en wat er gebeurde. In **Beheer** → **Trainingen gedaan** staat
dat onder **Automatische pogingen**. Zo zie je ook achteraf of de mail is
gelukt, en zo niet, waarom. De logboeken van Vercel bewaren dat op het gratis
abonnement maar een uur.

1. Open `supabase/migrations/20261116090000_weekmail_pogingen.sql` op GitHub
   en kopieer het met **Copy raw file**.
2. Supabase → **SQL Editor** → **+ New query**. Plak het in dat lege venster.
3. Klik op **Run**. Onderin hoort `Success. No rows returned` te staan. Twee
   keer draaien kan geen kwaad.

Opnieuw publiceren is niet nodig. Alleen jij kunt de pogingen zien; niemand
kan ze met een gewone inlog wijzigen.

**Controleren:** open `/diagnose`. Bij **Weekmail (maandag vanaf 08:00)**
hoort een vinkje te staan. Staat er dat de tabel voor de pogingen ontbreekt,
dan is deze stap nog niet gelukt.

**Staat er in Beheer een rode waarschuwing dat Vercel niet heeft
aangeroepen?** Kijk dan in Vercel bij **Settings** → **Cron Jobs** of
`/api/weekmail` erbij staat en of de vaste aanroepen aanstaan. Met **Weekmail
nu versturen** stuur je de mail intussen zelf.

---

## Stap 5 — Instellingen die nog kloppen moeten

Voordat je echte uren gaat bijhouden:

- **Contracturen per week.** Leg dit vast bij Beheer; de jaarnorm rolt er
  vanzelf uit. Zonder contract kan het portaal geen norm berekenen.
- **Datum indiensttreding.** Bepaalt de berekening naar rato in het eerste
  jaar. Staat in `profielen`, veld `in_dienst_vanaf`.
- **Schoolvakanties.** Vul per schooljaar de officiële data van regio Noord in.
  Ze veranderen niets aan het aantal uren: de jaarnorm van 1659 uur is de
  netto jaartaak uit de cao, waar de 428 vakantie-uren al vanaf zijn. Ze bepalen
  wanneer die uren gemaakt horen te worden — de normlijn staat stil in een
  schoolvakantie. Ontbreken ze, dan lijkt het in juli alsof er achterstand is.
  Eén uitzondering waarbij ze wél het aantal bepalen: bij een dienstverband dat
  midden in het jaar begint of eindigt, wordt de norm naar rato over de
  inzetbare dagen berekend.
- **Soorten afspraken.** Vul bij Beheer je eigen soorten aan, met de juiste
  uren per soort.
- **Kilometervergoeding.** Staat na stap 4d op € 0,25 per km; aan te passen
  bij **Beheer → Instellingen**. Een rit houdt de vergoeding die gold toen hij
  werd opgeslagen.
- **Logo.** Staat erin: `public/logo.svg` is het echte appel-puzzellogo, omgezet
  uit `appel-logo.eps` naar vectorpaden. Wil je het ooit vervangen, dan is dat
  hetzelfde bestand overschrijven; het logo staat op het inlogscherm, in de kop
  van elke pagina en op de afdrukken.

---

## Stap 6 — Eigen webadres

Je portaal staat nu op een `vercel.app`-adres. Voor `portaal.dekleuterspecialist.nl`:

1. In Vercel: **Settings** → **Domains** → voeg `portaal.dekleuterspecialist.nl`
   toe.
2. Vercel toont een CNAME-regel.
3. Bij Strato: open het DNS-beheer van `dekleuterspecialist.nl` en zet die
   CNAME-regel erin.
4. Na een tot enkele uren staat het adres live, met een geldig beveiligingsslot
   (https) dat Vercel zelf regelt.

---

## Voordat er echte gegevens in gaan

- **Zet er niets echts in zolang er geen inlog is.** Het adres is nu voor
  iedereen met de link toegankelijk.
- **Back-up.** `SPEC.md` hoofdstuk 3 vraagt om een nachtelijke kopie naar Strato
  HiDrive. Supabase maakt zelf al dagelijkse back-ups; de kopie naar HiDrive
  komt daar bovenop en moet nog worden ingericht.
- **Geen leerlinggegevens.** Het portaal waarschuwt bij elk tekstveld, maar de
  regel blijft: alleen zakelijke afspraken.
- **AVG.** Je legt arbeidstijden van een medewerker vast. Een korte
  verwerkersovereenkomst met Supabase en Vercel en een regeling hoe lang je de
  gegevens bewaart horen erbij (`SPEC.md` fase 6). Voor de kilometers gaat het
  thuisadres van de medewerker naar Google (stap 4d); neem dat mee.

---

## Wat nog niet af is

| Onderwerp | Staat |
|---|---|
| Inloggen met e-mail en wachtwoord | gebouwd |
| Gegevens bewaren in de database | gebouwd |
| Contracturen vastleggen in Beheer | gebouwd |
| Medewerkers aanmaken en wijzigen in Beheer | gebouwd |
| Medewerkers uitnodigen per link of e-mail | gebouwd — zie stap 4b, eerst de migratie draaien |
| Wekker tegen de pauzestand van Supabase | gebouwd — zie stap 4c |
| Rittenregistratie (tabblad Ritten) | gebouwd — zie stap 4d, eerst de SQL draaien |
| Trainingen gedaan met vinkje Factuur verstuurd (Beheer) | gebouwd — zie stap 4e, eerst de SQL draaien |
| Agenda medewerkers (Beheer, knop rechtsboven) | gebouwd |
| Weekmail op maandag vanaf 08:00, met herkansing tot en met dinsdag | gebouwd — zie stap 4e, eerst de mailbox instellen in Vercel |
| Pogingen van de weekmail in Beheer | gebouwd — zie stap 4h, eerst de SQL draaien |
| Reistijd uit de ritten, met Afwijkende reistijd | gebouwd — zie stap 4f, eerst de SQL draaien |
| Afspraak verplaatsen en verwijderen vanuit de agenda | gebouwd |
| Verblijfskosten declareren, met vinkje Betaald in Beheer | gebouwd — zie stap 4g, eerst de SQL draaien |
| Tweestapsverificatie voor de beheerder | nog te bouwen |
| Schoolvakanties invoeren in Beheer | nog te bouwen |
| Instellingen wijzigen in Beheer | alleen de kilometervergoeding; de rest nog te lezen, niet te wijzigen |
| Wijzigingslog bekijken | triggers vullen hem al, scherm ontbreekt |
| Autorisatietest uit `SPEC.md` 9.7 | kan nu wel, staat nog open |
| Nachtelijke back-up naar HiDrive | nog in te richten |
