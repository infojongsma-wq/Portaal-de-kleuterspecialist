-- ============================================================================
-- Portaal De Kleuterspecialist — volledige database in één keer
-- ============================================================================
--
-- Plak dit hele bestand in de SQL Editor van een LEEG Supabase-project en
-- klik op Run. Daarmee staat de database in één keer goed.
--
-- HEB JE DIT AL EERDER GEDRAAID? Draai dit bestand dan NIET opnieuw; dat
-- loopt vast op tabellen die al bestaan. Draai in plaats daarvan alleen de
-- losse migratiebestanden die er sindsdien bij zijn gekomen.
--
-- Dit bestand is samengesteld uit de losse bestanden in `migrations/`, in
-- volgorde. Gebruik óf dit bestand, óf `npx supabase db push` met de losse
-- migraties — niet allebei.
--
-- Onderdelen:
--   1. 20260803120000_basisschema.sql
--   2. 20260803120100_wijzigingslog.sql
--   3. 20260803120200_rls.sql
--   4. 20260803120300_startgegevens.sql
--   5. 20260803150000_dagdelen_en_ongeplande_afspraken.sql
--   6. 20260914090000_urencategorieen_en_observatie.sql
--   7. 20260914120000_profiel_bij_inlog.sql
--   8. 20260925090000_profielbewaking_alleen_voor_gebruikers.sql
--   9. 20261005090000_eigen_uren_zonder_school.sql
--  10. 20261005120000_ritten.sql
--  11. 20261026090000_trainingen_gedaan_en_weekmail.sql
--  12. 20261027090000_reistijd_via_ritten.sql
--  13. 20261102090000_verblijfskosten.sql
--  14. 20261116090000_weekmail_pogingen.sql
--
-- ============================================================================



-- ============================================================================
-- UIT: 20260803120000_basisschema.sql
-- ============================================================================

-- Basisschema van het urenregistratie- en planningsportaal.
-- Volgt SPEC.md hoofdstuk 4. Alle tabel- en kolomnamen in het Nederlands,
-- snake_case, primaire sleutel `id uuid`.

-- ---------------------------------------------------------------------------
-- Hulpfunctie: `gewijzigd_op` bijwerken bij elke update.
-- ---------------------------------------------------------------------------

create or replace function public.zet_gewijzigd_op()
returns trigger
language plpgsql
as $$
begin
  new.gewijzigd_op := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4.1 profielen
-- ---------------------------------------------------------------------------

create table public.profielen (
  id                   uuid primary key default gen_random_uuid(),
  auth_gebruiker_id    uuid unique references auth.users(id) on delete cascade,
  voornaam             text not null,
  achternaam           text not null,
  email                text not null unique,
  telefoon             text,
  rol                  text not null check (rol in ('beheerder', 'medewerker')),
  standplaats_adres    text,
  standplaats_postcode text,
  standplaats_plaats   text,
  standplaats_lat      numeric(9, 6),
  standplaats_lng      numeric(9, 6),
  in_dienst_vanaf      date,
  uit_dienst_per       date,
  actief               boolean not null default true,
  aangemaakt_op        timestamptz not null default now(),
  gewijzigd_op         timestamptz,

  constraint profielen_dienstverband_op_volgorde
    check (uit_dienst_per is null or in_dienst_vanaf is null
           or uit_dienst_per >= in_dienst_vanaf)
);

create trigger profielen_gewijzigd_op
  before update on public.profielen
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.2 contracten
-- Meerdere per medewerker; bij urenwijziging een nieuw contract met een
-- nieuwe ingangsdatum. De persoonlijke jaarnorm wordt altijd berekend als
-- norm_fulltime × werktijdfactor en nooit los opgeslagen.
-- ---------------------------------------------------------------------------

create table public.contracten (
  id                      uuid primary key default gen_random_uuid(),
  profiel_id              uuid not null references public.profielen(id) on delete cascade,
  ingangsdatum            date not null,
  einddatum               date,
  uren_per_week           numeric(5, 2) not null check (uren_per_week > 0),
  -- 40 is de fulltime werkweek uit SPEC.md hoofdstuk 2; zie ook
  -- lib/uren/constants.ts, waar dezelfde deler staat.
  werktijdfactor          numeric(5, 4) generated always as (uren_per_week / 40) stored,
  norm_fulltime           numeric(7, 2) not null default 1659,
  referentieperiode_start date not null default '2026-01-01',
  aangemaakt_op           timestamptz not null default now(),
  gewijzigd_op            timestamptz,

  constraint contracten_looptijd_op_volgorde
    check (einddatum is null or einddatum >= ingangsdatum)
);

create index contracten_profiel_idx on public.contracten (profiel_id, ingangsdatum);

create trigger contracten_gewijzigd_op
  before update on public.contracten
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.3 klanten
-- ---------------------------------------------------------------------------

create table public.klanten (
  id                         uuid primary key default gen_random_uuid(),
  naam                       text not null,
  plaats                     text not null,
  adres                      text,
  postcode                   text,
  land                       text default 'NL',
  lat                        numeric(9, 6),
  lng                        numeric(9, 6),
  reistijd_enkel_minuten     integer check (reistijd_enkel_minuten >= 0),
  reisafstand_enkel_km       numeric(6, 1) check (reisafstand_enkel_km >= 0),
  reisgegevens_bijgewerkt_op timestamptz,
  telefoon_algemeen          text,
  email_algemeen             text,
  website                    text,
  notitie                    text,
  actief                     boolean not null default true,
  aangemaakt_door            uuid references public.profielen(id),
  aangemaakt_op              timestamptz not null default now(),
  gewijzigd_op               timestamptz
);

-- Voor het zoekveld met automatisch aanvullen (SPEC.md 4.3 en 6.2).
create index klanten_naam_idx on public.klanten (lower(naam));
create index klanten_plaats_idx on public.klanten (lower(plaats));

create trigger klanten_gewijzigd_op
  before update on public.klanten
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.4 contactpersonen
-- ---------------------------------------------------------------------------

create table public.contactpersonen (
  id            uuid primary key default gen_random_uuid(),
  klant_id      uuid not null references public.klanten(id) on delete cascade,
  naam          text not null,
  functie       text,
  telefoon      text,
  email         text,
  is_primair    boolean not null default false,
  notitie       text,
  aangemaakt_op timestamptz not null default now(),
  gewijzigd_op  timestamptz
);

create index contactpersonen_klant_idx on public.contactpersonen (klant_id);

-- Maximaal één primaire contactpersoon per klant (SPEC.md 4.4).
create unique index contactpersonen_een_primair_per_klant
  on public.contactpersonen (klant_id)
  where is_primair;

create trigger contactpersonen_gewijzigd_op
  before update on public.contactpersonen
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.5 activiteitsoorten
-- Instelbaar in het beheerdersportaal. De uren per soort staan hier en
-- nergens anders — nooit hardcoderen in de applicatiecode.
-- ---------------------------------------------------------------------------

create table public.activiteitsoorten (
  id                 uuid primary key default gen_random_uuid(),
  naam               text not null unique,
  uren_op_locatie    numeric(4, 2) not null check (uren_op_locatie >= 0),
  uren_voorbereiding numeric(4, 2) not null check (uren_voorbereiding >= 0),
  kleur              text not null default '#3b82f6',
  volgorde           integer not null default 0,
  handmatige_uren    boolean not null default false,
  actief             boolean not null default true,
  aangemaakt_op      timestamptz not null default now(),
  gewijzigd_op       timestamptz
);

create trigger activiteitsoorten_gewijzigd_op
  before update on public.activiteitsoorten
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.6 afspraken
-- ---------------------------------------------------------------------------

create table public.afspraken (
  id                     uuid primary key default gen_random_uuid(),
  klant_id               uuid not null references public.klanten(id),
  contactpersoon_id      uuid references public.contactpersonen(id) on delete set null,
  medewerker_id          uuid not null references public.profielen(id),
  activiteitsoort_id     uuid not null references public.activiteitsoorten(id),

  titel                  text not null,
  datum                  date not null,
  dagdeel                text not null
                         check (dagdeel in ('ochtend', 'middag', 'hele_dag', 'anders')),
  anders_omschrijving    text,
  starttijd              time,
  eindtijd               time,

  voorbereiding_datum    date not null,
  uren_op_locatie        numeric(4, 2) not null check (uren_op_locatie >= 0),
  uren_voorbereiding     numeric(4, 2) not null check (uren_voorbereiding >= 0),
  reistijd_enkel_minuten integer check (reistijd_enkel_minuten >= 0),
  reisafstand_enkel_km   numeric(6, 1) check (reisafstand_enkel_km >= 0),
  reisgegevens_bron      text check (reisgegevens_bron in ('automatisch', 'handmatig')),

  status                 text not null default 'gepland'
                         check (status in ('gepland', 'voltooid', 'geannuleerd', 'verzet')),
  voltooid_op            timestamptz,
  voorbereiding_gedaan   boolean not null default false,
  verzet_naar_id         uuid references public.afspraken(id) on delete set null,

  -- Alleen zakelijke afspraken. Geen namen of bijzonderheden van individuele
  -- leerlingen (SPEC.md 4.6).
  afspraken_met_klant    text,
  notitie                text,

  gewijzigd_door         uuid references public.profielen(id),
  aangemaakt_op          timestamptz not null default now(),
  gewijzigd_op           timestamptz,

  -- "Anders, namelijk" is verplicht zodra dagdeel op 'anders' staat.
  constraint afspraken_anders_toegelicht
    check (dagdeel <> 'anders' or coalesce(btrim(anders_omschrijving), '') <> ''),

  constraint afspraken_tijden_op_volgorde
    check (starttijd is null or eindtijd is null or eindtijd > starttijd),

  constraint afspraken_verzet_verwijst_naar_andere_afspraak
    check (verzet_naar_id is null or verzet_naar_id <> id)
);

create index afspraken_medewerker_datum_idx on public.afspraken (medewerker_id, datum);
create index afspraken_voorbereiding_idx on public.afspraken (medewerker_id, voorbereiding_datum);
create index afspraken_klant_idx on public.afspraken (klant_id, datum desc);

create trigger afspraken_gewijzigd_op
  before update on public.afspraken
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.7 urenregels
-- Alle uren komen hier samen: automatisch afgeleid uit afspraken én
-- handmatig geboekt.
-- ---------------------------------------------------------------------------

create table public.urenregels (
  id            uuid primary key default gen_random_uuid(),
  medewerker_id uuid not null references public.profielen(id),
  datum         date not null,
  afspraak_id   uuid references public.afspraken(id) on delete cascade,
  categorie     text not null check (categorie in (
                  'op_locatie', 'voorbereiding', 'reistijd', 'administratie',
                  'overleg', 'scholing', 'acquisitie', 'overig',
                  -- Nog niet in scope, alvast toegestaan zodat verlof- en
                  -- ziekteregistratie later geen migratie vraagt (SPEC.md 4.7).
                  'verlof', 'ziekte', 'feestdag')),
  uren          numeric(5, 2) not null check (uren >= 0),
  toelichting   text,
  bron          text not null check (bron in ('automatisch', 'handmatig')),
  aangemaakt_op timestamptz not null default now(),
  gewijzigd_op  timestamptz
);

create index urenregels_medewerker_datum_idx on public.urenregels (medewerker_id, datum);
create index urenregels_afspraak_idx on public.urenregels (afspraak_id);

create trigger urenregels_gewijzigd_op
  before update on public.urenregels
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.8 niet_inzetbare_dagen
-- Bepaalt over hoeveel dagen de jaarnorm wordt uitgesmeerd (SPEC.md 5.4).
-- Uren boeken op deze dagen blijft toegestaan.
-- ---------------------------------------------------------------------------

create table public.niet_inzetbare_dagen (
  id            uuid primary key default gen_random_uuid(),
  datum         date not null unique,
  soort         text not null check (soort in ('schoolvakantie', 'feestdag', 'overig')),
  omschrijving  text not null,
  regio         text not null default 'Noord',
  aangemaakt_op timestamptz not null default now(),
  gewijzigd_op  timestamptz
);

create index niet_inzetbare_dagen_datum_idx on public.niet_inzetbare_dagen (datum);

create trigger niet_inzetbare_dagen_gewijzigd_op
  before update on public.niet_inzetbare_dagen
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.9 instellingen — precies één rij.
-- ---------------------------------------------------------------------------

create table public.instellingen (
  id                            uuid primary key default gen_random_uuid(),
  -- Dwingt af dat er nooit meer dan één rij bestaat.
  enige_rij                     boolean not null default true,
  eigen_reistijd_uren_per_dag   numeric(4, 2) not null default 2.00
                                check (eigen_reistijd_uren_per_dag >= 0),
  kilometervergoeding_per_km    numeric(5, 3),
  reistijd_afronding_minuten    integer not null default 5
                                check (reistijd_afronding_minuten > 0),
  max_uren_per_dag_waarschuwing numeric(4, 2) not null default 12.00
                                check (max_uren_per_dag_waarschuwing > 0),
  aangemaakt_op                 timestamptz not null default now(),
  gewijzigd_op                  timestamptz,

  constraint instellingen_enige_rij_waar check (enige_rij),
  constraint instellingen_enige_rij_uniek unique (enige_rij)
);

create trigger instellingen_gewijzigd_op
  before update on public.instellingen
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 4.10 wijzigingslog — alleen leesbaar voor de beheerder, nooit bewerkbaar.
-- ---------------------------------------------------------------------------

create table public.wijzigingslog (
  id            uuid primary key default gen_random_uuid(),
  gebruiker_id  uuid references public.profielen(id),
  tabel         text not null,
  record_id     uuid not null,
  actie         text not null check (actie in ('insert', 'update', 'delete')),
  oude_waarde   jsonb,
  nieuwe_waarde jsonb,
  tijdstip      timestamptz not null default now(),
  aangemaakt_op timestamptz not null default now(),
  gewijzigd_op  timestamptz
);

create index wijzigingslog_record_idx on public.wijzigingslog (tabel, record_id, tijdstip desc);


-- ============================================================================
-- UIT: 20260803120100_wijzigingslog.sql
-- ============================================================================

-- Wijzigingslog vullen met triggers op `afspraken` en `urenregels`
-- (SPEC.md 4.10). De log is alleen leesbaar voor de beheerder en wordt nooit
-- vanuit de applicatie geschreven.

create or replace function public.log_wijziging()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  profiel uuid;
begin
  -- De gebruiker die de wijziging doet, herleid via het profiel. Blijft null
  -- bij acties zonder ingelogde gebruiker, bijvoorbeeld een migratie.
  select id into profiel from public.profielen where auth_gebruiker_id = auth.uid();

  if tg_op = 'DELETE' then
    insert into public.wijzigingslog (gebruiker_id, tabel, record_id, actie, oude_waarde)
    values (profiel, tg_table_name, old.id, 'delete', to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    insert into public.wijzigingslog (gebruiker_id, tabel, record_id, actie, oude_waarde, nieuwe_waarde)
    values (profiel, tg_table_name, new.id, 'update', to_jsonb(old), to_jsonb(new));
    return new;
  else
    insert into public.wijzigingslog (gebruiker_id, tabel, record_id, actie, nieuwe_waarde)
    values (profiel, tg_table_name, new.id, 'insert', to_jsonb(new));
    return new;
  end if;
end;
$$;

create trigger afspraken_wijzigingslog
  after insert or update or delete on public.afspraken
  for each row execute function public.log_wijziging();

create trigger urenregels_wijzigingslog
  after insert or update or delete on public.urenregels
  for each row execute function public.log_wijziging();


-- ============================================================================
-- UIT: 20260803120200_rls.sql
-- ============================================================================

-- Row Level Security (SPEC.md hoofdstuk 7).
--
-- Op elke tabel staat RLS aan. Een tabel zonder policy is een bug.
--
-- De rol van de gebruiker komt uit `profielen`, opgehaald via een
-- `security definer`-functie. Nooit uit een JWT-claim die de client zelf kan
-- zetten.

-- ---------------------------------------------------------------------------
-- Hulpfuncties.
--
-- `security definer` is hier nodig: de functies lezen `profielen` terwijl op
-- die tabel zelf ook RLS staat. Zonder definer-rechten zou de policy op
-- profielen zichzelf aanroepen en oneindig doorlopen.
-- ---------------------------------------------------------------------------

create or replace function public.huidig_profiel_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.profielen where auth_gebruiker_id = auth.uid();
$$;

create or replace function public.is_beheerder()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profielen
    where auth_gebruiker_id = auth.uid()
      and rol = 'beheerder'
      and actief
  );
$$;

revoke execute on function public.huidig_profiel_id() from public;
revoke execute on function public.is_beheerder() from public;
grant execute on function public.huidig_profiel_id() to authenticated;
grant execute on function public.is_beheerder() to authenticated;

-- ---------------------------------------------------------------------------
-- Een medewerker mag het eigen profiel bijwerken, maar niet de velden die over
-- de arbeidsrelatie gaan. RLS werkt niet op kolomniveau, dus dat gaat via een
-- trigger (SPEC.md 7, "alleen eigen rij lezen en beperkt bijwerken").
-- ---------------------------------------------------------------------------

create or replace function public.bewaak_profielvelden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_beheerder() then
    return new;
  end if;

  if new.rol is distinct from old.rol
     or new.actief is distinct from old.actief
     or new.in_dienst_vanaf is distinct from old.in_dienst_vanaf
     or new.uit_dienst_per is distinct from old.uit_dienst_per
     or new.email is distinct from old.email
     or new.auth_gebruiker_id is distinct from old.auth_gebruiker_id then
    raise exception
      'Rol, dienstverband, e-mailadres en account kunnen alleen door een beheerder worden gewijzigd.';
  end if;

  return new;
end;
$$;

create trigger profielen_bewaak_velden
  before update on public.profielen
  for each row execute function public.bewaak_profielvelden();

-- ---------------------------------------------------------------------------
-- RLS aanzetten op alle tabellen.
-- ---------------------------------------------------------------------------

alter table public.profielen            enable row level security;
alter table public.contracten           enable row level security;
alter table public.klanten              enable row level security;
alter table public.contactpersonen      enable row level security;
alter table public.activiteitsoorten    enable row level security;
alter table public.afspraken            enable row level security;
alter table public.urenregels           enable row level security;
alter table public.niet_inzetbare_dagen enable row level security;
alter table public.instellingen         enable row level security;
alter table public.wijzigingslog        enable row level security;

-- ---------------------------------------------------------------------------
-- profielen — medewerker leest de eigen rij en werkt die beperkt bij.
-- ---------------------------------------------------------------------------

create policy profielen_lezen_eigen on public.profielen
  for select to authenticated
  using (auth_gebruiker_id = auth.uid() or public.is_beheerder());

create policy profielen_bijwerken_eigen on public.profielen
  for update to authenticated
  using (auth_gebruiker_id = auth.uid() or public.is_beheerder())
  with check (auth_gebruiker_id = auth.uid() or public.is_beheerder());

create policy profielen_beheerder_toevoegen on public.profielen
  for insert to authenticated
  with check (public.is_beheerder());

create policy profielen_beheerder_verwijderen on public.profielen
  for delete to authenticated
  using (public.is_beheerder());

-- ---------------------------------------------------------------------------
-- contracten — medewerker leest alleen het eigen contract.
-- ---------------------------------------------------------------------------

create policy contracten_lezen_eigen on public.contracten
  for select to authenticated
  using (profiel_id = public.huidig_profiel_id() or public.is_beheerder());

create policy contracten_beheerder_schrijven on public.contracten
  for all to authenticated
  using (public.is_beheerder())
  with check (public.is_beheerder());

-- ---------------------------------------------------------------------------
-- klanten en contactpersonen — gedeeld; iedere ingelogde medewerker leest en
-- schrijft (SPEC.md 7).
-- ---------------------------------------------------------------------------

create policy klanten_lezen on public.klanten
  for select to authenticated
  using (true);

create policy klanten_schrijven on public.klanten
  for insert to authenticated
  with check (true);

create policy klanten_bijwerken on public.klanten
  for update to authenticated
  using (true)
  with check (true);

-- Verwijderen blijft bij de beheerder: klanten hangen aan afspraken en uren.
create policy klanten_beheerder_verwijderen on public.klanten
  for delete to authenticated
  using (public.is_beheerder());

create policy contactpersonen_lezen on public.contactpersonen
  for select to authenticated
  using (true);

create policy contactpersonen_schrijven on public.contactpersonen
  for insert to authenticated
  with check (true);

create policy contactpersonen_bijwerken on public.contactpersonen
  for update to authenticated
  using (true)
  with check (true);

create policy contactpersonen_verwijderen on public.contactpersonen
  for delete to authenticated
  using (true);

-- ---------------------------------------------------------------------------
-- afspraken — alleen de eigen afspraken (SPEC.md 7 en testeis 9.7).
-- ---------------------------------------------------------------------------

create policy afspraken_lezen_eigen on public.afspraken
  for select to authenticated
  using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

create policy afspraken_toevoegen_eigen on public.afspraken
  for insert to authenticated
  with check (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

-- `using` houdt andermans rijen buiten bereik, `with check` voorkomt dat een
-- eigen afspraak op naam van een ander wordt gezet.
create policy afspraken_bijwerken_eigen on public.afspraken
  for update to authenticated
  using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder())
  with check (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

create policy afspraken_verwijderen_eigen on public.afspraken
  for delete to authenticated
  using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

-- ---------------------------------------------------------------------------
-- urenregels — alleen de eigen uren.
-- ---------------------------------------------------------------------------

create policy urenregels_lezen_eigen on public.urenregels
  for select to authenticated
  using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

create policy urenregels_toevoegen_eigen on public.urenregels
  for insert to authenticated
  with check (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

create policy urenregels_bijwerken_eigen on public.urenregels
  for update to authenticated
  using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder())
  with check (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

create policy urenregels_verwijderen_eigen on public.urenregels
  for delete to authenticated
  using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());

-- ---------------------------------------------------------------------------
-- Stamgegevens — medewerker leest, beheerder beheert.
-- ---------------------------------------------------------------------------

create policy activiteitsoorten_lezen on public.activiteitsoorten
  for select to authenticated
  using (true);

create policy activiteitsoorten_beheerder_schrijven on public.activiteitsoorten
  for all to authenticated
  using (public.is_beheerder())
  with check (public.is_beheerder());

create policy niet_inzetbare_dagen_lezen on public.niet_inzetbare_dagen
  for select to authenticated
  using (true);

create policy niet_inzetbare_dagen_beheerder_schrijven on public.niet_inzetbare_dagen
  for all to authenticated
  using (public.is_beheerder())
  with check (public.is_beheerder());

create policy instellingen_lezen on public.instellingen
  for select to authenticated
  using (true);

create policy instellingen_beheerder_schrijven on public.instellingen
  for all to authenticated
  using (public.is_beheerder())
  with check (public.is_beheerder());

-- ---------------------------------------------------------------------------
-- wijzigingslog — beheerder leest, niemand schrijft of wijzigt.
-- Vullen gebeurt uitsluitend via de `security definer`-trigger.
-- ---------------------------------------------------------------------------

create policy wijzigingslog_beheerder_lezen on public.wijzigingslog
  for select to authenticated
  using (public.is_beheerder());


-- ============================================================================
-- UIT: 20260803120300_startgegevens.sql
-- ============================================================================

-- Startgegevens: de waarden die de applicatie nodig heeft om te kunnen rekenen
-- (SPEC.md 4.5 en 4.9). Geen persoonsgegevens.

-- Activiteitsoorten (SPEC.md 4.5). De uren staan hier en nergens anders;
-- de beheerder past ze aan in het beheerdersportaal.
insert into public.activiteitsoorten
  (naam, uren_op_locatie, uren_voorbereiding, kleur, volgorde, handmatige_uren)
values
  ('Training',   3.00, 3.00, '#2563eb', 10, false),
  ('Observatie', 3.50, 0.50, '#16a34a', 20, false),
  ('Anders',     0.00, 0.00, '#78716c', 30, true)
on conflict (naam) do nothing;

-- De enige rij met instellingen (SPEC.md 4.9).
insert into public.instellingen
  (eigen_reistijd_uren_per_dag, reistijd_afronding_minuten, max_uren_per_dag_waarschuwing)
values
  (2.00, 5, 12.00)
on conflict (enige_rij) do nothing;


-- ============================================================================
-- UIT: 20260803150000_dagdelen_en_ongeplande_afspraken.sql
-- ============================================================================

-- Twee wijzigingen aan `afspraken` op verzoek van de opdrachtgever.
--
-- 1. Een afspraak kan meerdere dagdelen beslaan. `dagdeel` wordt daarom een
--    lijst. "Hele dag" is geen aparte waarde meer: dat is ochtend én middag,
--    zodat er geen tegenstrijdige invoer kan ontstaan.
--
-- 2. Een training kan met de school zijn afgesproken zonder dat er al een
--    datum is — "nog in te plannen". Zulke afspraken hebben geen datum en
--    tellen nergens in mee tot die is ingevuld.

-- ---------------------------------------------------------------------------
-- 1. dagdeel wordt dagdelen
-- ---------------------------------------------------------------------------

alter table public.afspraken
  add column dagdelen text[];

-- Bestaande rijen omzetten; 'hele_dag' wordt ochtend plus middag.
update public.afspraken
set dagdelen = case dagdeel
  when 'hele_dag' then array['ochtend', 'middag']
  else array[dagdeel]
end;

alter table public.afspraken
  alter column dagdelen set not null,
  drop constraint afspraken_anders_toegelicht,
  drop column dagdeel;

alter table public.afspraken
  add constraint afspraken_dagdelen_niet_leeg
    check (array_length(dagdelen, 1) >= 1),
  add constraint afspraken_dagdelen_toegestaan
    check (dagdelen <@ array['ochtend', 'middag', 'anders']),
  -- "Anders, namelijk" blijft verplicht zodra 'anders' is aangevinkt.
  add constraint afspraken_anders_toegelicht
    check ('anders' <> all (dagdelen)
           or coalesce(btrim(anders_omschrijving), '') <> '');

-- ---------------------------------------------------------------------------
-- 2. Afspraken zonder datum
-- ---------------------------------------------------------------------------

alter table public.afspraken
  alter column datum drop not null,
  alter column voorbereiding_datum drop not null;

-- Zonder datum is er ook geen voorbereidingsdatum, en andersom hoort een
-- ingeplande afspraak er altijd een te hebben.
alter table public.afspraken
  add constraint afspraken_datums_horen_bij_elkaar
    check ((datum is null) = (voorbereiding_datum is null));

-- Een afspraak zonder datum kan niet voltooid of verzet zijn.
alter table public.afspraken
  add constraint afspraken_zonder_datum_is_gepland
    check (datum is not null or status in ('gepland', 'geannuleerd'));

comment on column public.afspraken.datum is
  'Dag van het bezoek. NULL betekent: met de school afgesproken, nog in te plannen.';

-- Voor de lijst "afgesproken trainingen" per school.
create index afspraken_klant_ongepland_idx
  on public.afspraken (klant_id)
  where datum is null;


-- ============================================================================
-- UIT: 20260914090000_urencategorieen_en_observatie.sql
-- ============================================================================

-- Twee wijzigingen op verzoek van de opdrachtgever.
--
-- 1. De medewerker boekt handmatige uren in vijf categorieën: inlezen
--    trainingen, literatuur lezen, overleg, reistijd boven het uur enkele
--    reis, en overig. De eerste twee bestonden nog niet.
--
-- 2. Een observatie kost 1 uur voorbereiding in plaats van een half uur.
--    LET OP: SPEC.md hoofdstuk 2 en 5.1 noemen nog 0,50. De waarde staat in
--    de database en niet in de code, dus dit is een instelling en geen
--    codewijziging — maar SPEC.md wijkt er nu van af.

-- ---------------------------------------------------------------------------
-- 1. Nieuwe categorieën
-- ---------------------------------------------------------------------------

alter table public.urenregels
  drop constraint urenregels_categorie_check;

alter table public.urenregels
  add constraint urenregels_categorie_check check (categorie in (
    -- Afgeleid uit afspraken; niet handmatig te boeken.
    'op_locatie', 'voorbereiding', 'reistijd',
    -- Handmatig te boeken door de medewerker.
    'inlezen_trainingen', 'literatuur_lezen', 'overleg', 'overig',
    -- Bestaande categorieën; blijven geldig voor eerder geboekte uren.
    'administratie', 'scholing', 'acquisitie',
    -- Nog niet in scope, alvast toegestaan (SPEC.md 4.7).
    'verlof', 'ziekte', 'feestdag'));

comment on column public.urenregels.categorie is
  'Reistijd die handmatig wordt geboekt betreft de reistijd boven het uur enkele reis; zie SPEC.md 5.2.';

-- ---------------------------------------------------------------------------
-- 2. Voorbereidingstijd van een observatie
-- ---------------------------------------------------------------------------

update public.activiteitsoorten
set uren_voorbereiding = 1.00
where naam = 'Observatie';

-- Bestaande afspraken houden de uren waarmee ze zijn vastgelegd (SPEC.md 4.6);
-- die worden hier dus bewust niet bijgewerkt.

-- ---------------------------------------------------------------------------
-- 3. Opruimen: de soort 'Anders'
--
-- Die bestond om de uren handmatig in te vullen, maar de medewerker ziet de
-- urenvelden niet meer en kan de soort dus niet kiezen. Alleen weghalen als er
-- geen enkele afspraak aan hangt; anders zou de herkomst van geboekte uren
-- verdwijnen.
-- ---------------------------------------------------------------------------

delete from public.activiteitsoorten
where naam = 'Anders'
  and not exists (
    select 1 from public.afspraken
    where afspraken.activiteitsoort_id = activiteitsoorten.id
  );

-- ---------------------------------------------------------------------------
-- 4. Kleuren uit de huisstijl
-- ---------------------------------------------------------------------------

update public.activiteitsoorten set kleur = '#026666' where naam = 'Training';
update public.activiteitsoorten set kleur = '#95c11f' where naam = 'Observatie';


-- ============================================================================
-- UIT: 20260914120000_profiel_bij_inlog.sql
-- ============================================================================

-- Een account in Supabase Auth en een rij in `profielen` zijn twee
-- verschillende dingen. Zonder die tweede kan de app niets: de rol, de
-- standplaats en het contract hangen eraan, en alle RLS-policies leiden er hun
-- antwoord uit af.
--
-- Deze trigger maakt het profiel aan zodra er een account bijkomt, zodat
-- inloggen nooit eindigt in een leeg scherm.

create or replace function public.maak_profiel_bij_nieuwe_gebruiker()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  bestaande_profielen integer;
  toegekende_rol text;
  gekozen_voornaam text;
  gekozen_achternaam text;
begin
  select count(*) into bestaande_profielen from public.profielen;

  -- De eerste die inlogt is de eigenaar en wordt beheerder. Iedereen daarna
  -- is medewerker; de beheerder kan dat naderhand wijzigen.
  toegekende_rol := case when bestaande_profielen = 0 then 'beheerder'
                         else 'medewerker' end;

  -- Namen kunnen bij de uitnodiging zijn meegegeven. Zo niet, dan is het deel
  -- vóór de @ een bruikbare eerste invulling.
  gekozen_voornaam := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'voornaam'), ''),
    split_part(new.email, '@', 1)
  );
  gekozen_achternaam := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'achternaam'), ''),
    ''
  );

  insert into public.profielen
    (auth_gebruiker_id, voornaam, achternaam, email, rol)
  values
    (new.id, gekozen_voornaam, gekozen_achternaam, new.email, toegekende_rol)
  -- Heeft de beheerder het profiel al aangemaakt en daarna pas uitgenodigd,
  -- dan wordt het bestaande profiel aan het account gekoppeld.
  on conflict (email) do update
    set auth_gebruiker_id = excluded.auth_gebruiker_id,
        gewijzigd_op = now();

  return new;
end;
$$;

create trigger bij_nieuwe_auth_gebruiker
  after insert on auth.users
  for each row execute function public.maak_profiel_bij_nieuwe_gebruiker();

-- ---------------------------------------------------------------------------
-- Een medewerker moet de eigen instellingen kunnen lezen om te kunnen rekenen.
-- Dat stond al zo in de policies; hier alleen een index zodat het opzoeken van
-- het profiel bij elke aanvraag snel blijft.
-- ---------------------------------------------------------------------------

create index if not exists profielen_auth_gebruiker_idx
  on public.profielen (auth_gebruiker_id);


-- ============================================================================
-- UIT: 20260925090000_profielbewaking_alleen_voor_gebruikers.sql
-- ============================================================================

-- De bewaking van profielvelden hield Supabase Auth zelf tegen.
--
-- De beheerder maakt eerst een profiel aan en nodigt de medewerker daarna uit.
-- Supabase Auth maakt dan een account, en de trigger `bij_nieuwe_auth_gebruiker`
-- koppelt dat account aan het bestaande profiel: een UPDATE van
-- `auth_gebruiker_id`. Die UPDATE komt niet van een ingelogde gebruiker maar van
-- Supabase Auth zelf. Daar is geen auth.uid(), dus is_beheerder() gaf false, en
-- de bewaking weigerde de koppeling. Supabase Auth meldde daarop "Database error
-- saving new user" en maakte het account niet aan — elke uitnodiging liep vast.
--
-- De bewaking is bedoeld tegen een medewerker die via het portaal aan zijn
-- eigen rol of dienstverband zit. Zo'n verzoek komt altijd binnen met een JWT
-- met de rol 'authenticated'. Een verzoek zonder JWT (Supabase Auth zelf, de SQL
-- Editor) of met de service_role-sleutel komt van de beheerkant; dat laat hij
-- voortaan door. Voor ingelogde gebruikers verandert er niets.

create or replace function public.bewaak_profielvelden()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  jwt_rol text;
begin
  -- PostgREST zet bij elk verzoek de claims van het token. Supabase Auth en de
  -- SQL Editor doen dat niet; dan is de instelling leeg of afwezig.
  jwt_rol := nullif(current_setting('request.jwt.claims', true), '')::json ->> 'role';

  if jwt_rol is null or jwt_rol = 'service_role' then
    return new;
  end if;

  if public.is_beheerder() then
    return new;
  end if;

  if new.rol is distinct from old.rol
     or new.actief is distinct from old.actief
     or new.in_dienst_vanaf is distinct from old.in_dienst_vanaf
     or new.uit_dienst_per is distinct from old.uit_dienst_per
     or new.email is distinct from old.email
     or new.auth_gebruiker_id is distinct from old.auth_gebruiker_id then
    raise exception
      'Rol, dienstverband, e-mailadres en account kunnen alleen door een beheerder worden gewijzigd.';
  end if;

  return new;
end;
$$;


-- ============================================================================
-- UIT: 20261005090000_eigen_uren_zonder_school.sql
-- ============================================================================

-- Drie soorten afspraken waarvoor de medewerker zelf de uren invult:
-- Literatuurstudie, Overig en Niet beschikbaar (op verzoek van de
-- opdrachtgever).
--
-- Daarvoor is nodig:
--
--  1. Een afspraak hoeft niet meer aan een school te hangen. Literatuurstudie
--     en "niet beschikbaar" gebeuren niet op een school. Dat een training of
--     observatie wél een school heeft, bewaakt de server action.
--
--  2. Per soort: onder welke urencategorie de zelf ingevulde uren vallen, en
--     of ze meetellen als gewerkte tijd. "Niet beschikbaar" is geen werk: het
--     staat in de agenda, maar telt niet mee voor de jaarnorm. De beheerder
--     kan dat per soort wijzigen.
--
-- LET OP: SPEC.md 4.6 noemt klant_id nog verplicht.

-- ---------------------------------------------------------------------------
-- 1. School niet meer verplicht
-- ---------------------------------------------------------------------------

alter table public.afspraken
  alter column klant_id drop not null;

comment on column public.afspraken.klant_id is
  'Leeg bij soorten zonder school, zoals literatuurstudie of niet beschikbaar.';

-- ---------------------------------------------------------------------------
-- 2. Waar de uren heen gaan, en of ze tellen
-- ---------------------------------------------------------------------------

-- "if not exists": wie dit per ongeluk twee keer in de SQL Editor draait,
-- krijgt geen foutmelding en geen dubbele kolommen.
alter table public.activiteitsoorten
  add column if not exists urencategorie text
    check (urencategorie in
      ('inlezen_trainingen', 'literatuur_lezen', 'overleg', 'overig')),
  add column if not exists telt_als_werktijd boolean not null default true;

comment on column public.activiteitsoorten.urencategorie is
  'Alleen bij handmatige uren: onder welke categorie de zelf ingevulde uren in de urenverantwoording vallen.';

comment on column public.activiteitsoorten.telt_als_werktijd is
  'Tellen de uren mee als gewerkte tijd? Uit bij bijvoorbeeld "Niet beschikbaar": wel in de agenda, niet in de jaarnorm.';

-- ---------------------------------------------------------------------------
-- 3. De drie nieuwe soorten
-- ---------------------------------------------------------------------------

insert into public.activiteitsoorten
  (naam, uren_op_locatie, uren_voorbereiding, kleur, volgorde,
   handmatige_uren, urencategorie, telt_als_werktijd)
values
  ('Literatuurstudie', 0, 0, '#94ab68', 30, true, 'literatuur_lezen', true),
  ('Overig',           0, 0, '#3a673a', 40, true, 'overig',           true),
  ('Niet beschikbaar', 0, 0, '#a8a29e', 50, true, null,               false)
on conflict (naam) do nothing;

-- De oude soort 'Anders' had ook zelf ingevulde uren, maar is in 20260914090000
-- al opgeruimd voor zover er niets aan hing. Staat hij er nog, dan zou hij nu
-- naast 'Overig' in het menu verschijnen. Op non-actief, zodat eerdere
-- afspraken hun soort houden.
update public.activiteitsoorten
set actief = false
where naam = 'Anders'
  and handmatige_uren;


-- ============================================================================
-- UIT: 20261005120000_ritten.sql
-- ============================================================================

-- Rittenregistratie, op verzoek van de opdrachtgever.
--
-- De medewerker legt per rit vast: de datum, het doel, van welke plaats naar
-- welke plaats, of het heen en terug was ("vice versa"), en de kilometers van
-- de enkele reis. De vergoeding per kilometer wordt bij het opslaan
-- overgenomen uit `instellingen`. Zo verandert een latere tariefwijziging
-- eerdere maanden niet; zo gaat het ook met de uren van een afspraak
-- (SPEC.md 4.6).
--
-- Het thuisadres staat al in `profielen` (standplaats_adres, _postcode en
-- _plaats). Daarvoor is niets nieuws nodig.
--
-- Dit bestand kan zonder fout een tweede keer draaien.

-- ---------------------------------------------------------------------------
-- 1. De tabel
-- ---------------------------------------------------------------------------

create table if not exists public.ritten (
  id                 uuid primary key default gen_random_uuid(),
  medewerker_id      uuid not null references public.profielen(id),
  datum              date not null,
  doel               text not null check (btrim(doel) <> ''),
  van_plaats         text not null check (btrim(van_plaats) <> ''),
  naar_plaats        text not null check (btrim(naar_plaats) <> ''),
  -- "Vice versa": heen en terug. De kilometers tellen dan dubbel.
  heen_en_terug      boolean not null default false,
  -- De enkele reis.
  km_enkel           numeric(6, 1) not null check (km_enkel > 0),
  -- Vastgelegd bij het opslaan, uit instellingen.kilometervergoeding_per_km.
  vergoeding_per_km  numeric(5, 3) not null check (vergoeding_per_km >= 0),
  aangemaakt_op      timestamptz not null default now(),
  gewijzigd_op       timestamptz
);

comment on table public.ritten is
  'Gereden ritten voor de kilometervergoeding (SPEC.md 4.11).';

create index if not exists ritten_medewerker_datum_idx
  on public.ritten (medewerker_id, datum);

create or replace trigger ritten_gewijzigd_op
  before update on public.ritten
  for each row execute function public.zet_gewijzigd_op();

-- Een vergoeding is geld: elke wijziging komt in het wijzigingslog, net als
-- bij afspraken en urenregels (SPEC.md 4.10).
create or replace trigger ritten_wijzigingslog
  after insert or update or delete on public.ritten
  for each row execute function public.log_wijziging();

-- ---------------------------------------------------------------------------
-- 2. Beveiliging: alleen de eigen ritten, de beheerder alles
-- ---------------------------------------------------------------------------

alter table public.ritten enable row level security;

-- In een do-blok, zodat een tweede keer draaien geen fout geeft.
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ritten'
      and policyname = 'ritten_lezen_eigen'
  ) then
    create policy ritten_lezen_eigen on public.ritten
      for select to authenticated
      using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ritten'
      and policyname = 'ritten_toevoegen_eigen'
  ) then
    create policy ritten_toevoegen_eigen on public.ritten
      for insert to authenticated
      with check (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());
  end if;

  -- `using` houdt andermans ritten buiten bereik, `with check` voorkomt dat een
  -- eigen rit op naam van een ander wordt gezet.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ritten'
      and policyname = 'ritten_bijwerken_eigen'
  ) then
    create policy ritten_bijwerken_eigen on public.ritten
      for update to authenticated
      using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder())
      with check (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'ritten'
      and policyname = 'ritten_verwijderen_eigen'
  ) then
    create policy ritten_verwijderen_eigen on public.ritten
      for delete to authenticated
      using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 3. Het tarief
-- ---------------------------------------------------------------------------

-- € 0,25 per km, zoals de opdrachtgever opgaf. Alleen als er nog niets staat;
-- daarna past de beheerder het aan in Beheer → Instellingen.
update public.instellingen
set kilometervergoeding_per_km = 0.25
where kilometervergoeding_per_km is null;

-- ---------------------------------------------------------------------------
-- 4. Supabase laten weten dat er een tabel bij is
-- ---------------------------------------------------------------------------

-- De koppeling tussen het portaal en de database (PostgREST) houdt een lijst
-- bij van alle tabellen. Meestal ziet hij een nieuwe tabel vanzelf; deze regel
-- zorgt dat het meteen gebeurt. Anders blijft het tabblad Ritten nog even
-- "Nog één stap" zeggen.
notify pgrst, 'reload schema';

-- ============================================================================
-- UIT: 20261026090000_trainingen_gedaan_en_weekmail.sql
-- ============================================================================

-- Trainingen gedaan, factuur verstuurd en de weekmail, op verzoek van de
-- opdrachtgever (SPEC.md 4.12, 4.13 en 6.6).
--
-- - `verstuurde_facturen`: de beheerder vinkt bij een gedane training aan dat
--   hij de school een factuur heeft gestuurd. Het portaal maakt zelf geen
--   facturen (SPEC.md hoofdstuk 10); dit is alleen de registratie dat het is
--   gebeurd.
-- - `weekmails` en `weekmail_trainingen`: welke weekmails er zijn verstuurd en
--   welke gedane trainingen daarin stonden. Zo komt een training één keer in
--   de mail, ook als hij later opnieuw wordt afgevinkt.
--
-- Alleen de beheerder kan bij deze tabellen. De weekmail op maandagochtend
-- draait zonder ingelogde gebruiker en gebruikt daarvoor de geheime sleutel;
-- die gaat langs de beveiligingsregels heen.
--
-- Dit bestand kan zonder fout een tweede keer draaien.

-- ---------------------------------------------------------------------------
-- 1. Factuur verstuurd
-- ---------------------------------------------------------------------------

create table if not exists public.verstuurde_facturen (
  id               uuid primary key default gen_random_uuid(),
  -- Eén vinkje per training. Wordt de afspraak verwijderd, dan het vinkje ook.
  afspraak_id      uuid not null unique
                   references public.afspraken(id) on delete cascade,
  verstuurd_op     date not null,
  vastgelegd_door  uuid references public.profielen(id),
  aangemaakt_op    timestamptz not null default now(),
  gewijzigd_op     timestamptz
);

comment on table public.verstuurde_facturen is
  'Bij welke gedane training de beheerder een factuur heeft verstuurd (SPEC.md 4.12).';

create or replace trigger verstuurde_facturen_gewijzigd_op
  before update on public.verstuurde_facturen
  for each row execute function public.zet_gewijzigd_op();

-- Het gaat om geld: aanvinken en weer uitvinken komt in het wijzigingslog.
create or replace trigger verstuurde_facturen_wijzigingslog
  after insert or update or delete on public.verstuurde_facturen
  for each row execute function public.log_wijziging();

-- ---------------------------------------------------------------------------
-- 2. Weekmail
-- ---------------------------------------------------------------------------

create table if not exists public.weekmails (
  id                 uuid primary key default gen_random_uuid(),
  -- ISO-week waarin de mail ging, bijvoorbeeld '2026-W44'.
  week               text not null check (week ~ '^\d{4}-W\d{2}$'),
  -- true: de vaste mail op maandagochtend. false: met de knop in Beheer.
  automatisch        boolean not null,
  -- Leeg zolang de mail nog onderweg is.
  verzonden_op       timestamptz,
  aantal_trainingen  integer not null default 0 check (aantal_trainingen >= 0),
  aangemaakt_op      timestamptz not null default now(),
  gewijzigd_op       timestamptz
);

comment on table public.weekmails is
  'Verstuurde weekmails met de nieuwe gedane trainingen (SPEC.md 4.13).';

-- Hooguit één vaste maandagmail per week. Vercel roept het adres op maandag
-- twee keer aan (zomer- en wintertijd); dit voorkomt een dubbele mail.
create unique index if not exists weekmails_een_automatische_per_week
  on public.weekmails (week) where automatisch;

create or replace trigger weekmails_gewijzigd_op
  before update on public.weekmails
  for each row execute function public.zet_gewijzigd_op();

create table if not exists public.weekmail_trainingen (
  id             uuid primary key default gen_random_uuid(),
  weekmail_id    uuid not null references public.weekmails(id) on delete cascade,
  -- Eén keer melden is genoeg.
  afspraak_id    uuid not null unique
                 references public.afspraken(id) on delete cascade,
  aangemaakt_op  timestamptz not null default now(),
  gewijzigd_op   timestamptz
);

comment on table public.weekmail_trainingen is
  'Welke gedane training in welke weekmail stond (SPEC.md 4.13).';

create index if not exists weekmail_trainingen_weekmail_idx
  on public.weekmail_trainingen (weekmail_id);

create or replace trigger weekmail_trainingen_gewijzigd_op
  before update on public.weekmail_trainingen
  for each row execute function public.zet_gewijzigd_op();

-- ---------------------------------------------------------------------------
-- 3. Beveiliging: alleen de beheerder
-- ---------------------------------------------------------------------------

alter table public.verstuurde_facturen enable row level security;
alter table public.weekmails enable row level security;
alter table public.weekmail_trainingen enable row level security;

-- In een do-blok, zodat een tweede keer draaien geen fout geeft. Een
-- medewerker krijgt geen policy en ziet dus niets.
do $$
declare
  tabel text;
begin
  foreach tabel in array array['verstuurde_facturen', 'weekmails', 'weekmail_trainingen']
  loop
    if not exists (
      select 1 from pg_policies
      where schemaname = 'public' and tablename = tabel
        and policyname = tabel || '_beheerder'
    ) then
      execute format(
        'create policy %I on public.%I for all to authenticated
           using (public.is_beheerder()) with check (public.is_beheerder())',
        tabel || '_beheerder',
        tabel
      );
    end if;
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- 4. Supabase laten weten dat er tabellen bij zijn
-- ---------------------------------------------------------------------------

notify pgrst, 'reload schema';

-- ============================================================================
-- UIT: 20261027090000_reistijd_via_ritten.sql
-- ============================================================================

-- Reistijd uit de rittenregistratie, op verzoek van de opdrachtgever
-- (SPEC.md 4.11 en 5.2).
--
-- De reistijd hoort niet meer bij een afspraak, maar bij een gereden rit. Per
-- rit komen er twee kolommen bij:
--
-- - `reisduur_enkel_minuten`: de reisduur van de enkele reis volgens de
--   routeplanner, zonder files, afgerond op instellingen.reistijd_afronding_minuten.
--   Leeg als die niet bekend is.
-- - `afwijkende_reistijd_minuten`: de werkelijke reistijd van de hele rit (bij
--   vice versa heen en terug samen), als de medewerker die zelf invult, bij
--   files of een omleiding. Leeg als de berekende reisduur geldt.
--
-- De reistijdkolommen van `afspraken` blijven staan voor eerdere gegevens,
-- maar tellen niet meer mee voor de uren.
--
-- De beveiliging van `ritten` verandert niet. Dit bestand kan zonder fout een
-- tweede keer draaien.

alter table public.ritten
  add column if not exists reisduur_enkel_minuten integer
    check (reisduur_enkel_minuten >= 0 and reisduur_enkel_minuten <= 1440);

alter table public.ritten
  add column if not exists afwijkende_reistijd_minuten integer
    check (afwijkende_reistijd_minuten >= 0 and afwijkende_reistijd_minuten <= 1440);

comment on column public.ritten.reisduur_enkel_minuten is
  'Reisduur van de enkele reis volgens de routeplanner, zonder files (SPEC.md 5.2).';
comment on column public.ritten.afwijkende_reistijd_minuten is
  'Werkelijke reistijd van de hele rit, door de medewerker ingevuld (SPEC.md 5.2).';

-- Supabase laten weten dat er kolommen bij zijn.
notify pgrst, 'reload schema';

-- ============================================================================
-- UIT: 20261102090000_verblijfskosten.sql
-- ============================================================================

-- Verblijfskosten, zoals een hotel, op verzoek van de opdrachtgever
-- (SPEC.md 4.14, 6.6 en 6.7).
--
-- De medewerker declareert ze bij de ritten: datum, omschrijving, bedrag en
-- doel. Een kopie van de bon stuurt ze per mail; die staat niet in het
-- portaal. De beheerder vinkt in Beheer aan wanneer het bedrag is betaald.
--
-- Beveiliging:
-- - een medewerker ziet alleen de eigen declaraties, en kan ze toevoegen,
--   wijzigen en verwijderen zolang ze niet betaald zijn;
-- - een medewerker kan een declaratie niet zelf op betaald zetten;
-- - de beheerder kan alles.
--
-- Dit bestand kan zonder fout een tweede keer draaien.

create table if not exists public.verblijfskosten (
  id                       uuid primary key default gen_random_uuid(),
  medewerker_id            uuid not null references public.profielen(id),
  datum                    date not null,
  omschrijving             text not null check (btrim(omschrijving) <> ''),
  bedrag                   numeric(8, 2) not null check (bedrag > 0),
  doel                     text not null check (btrim(doel) <> ''),
  -- Leeg zolang het bedrag niet is betaald.
  betaald_op               date,
  betaald_vastgelegd_door  uuid references public.profielen(id),
  aangemaakt_op            timestamptz not null default now(),
  gewijzigd_op             timestamptz
);

comment on table public.verblijfskosten is
  'Gedeclareerde verblijfskosten, zoals een hotel (SPEC.md 4.14).';

create index if not exists verblijfskosten_medewerker_datum_idx
  on public.verblijfskosten (medewerker_id, datum);

create or replace trigger verblijfskosten_gewijzigd_op
  before update on public.verblijfskosten
  for each row execute function public.zet_gewijzigd_op();

-- Het gaat om geld: elke wijziging komt in het wijzigingslog.
create or replace trigger verblijfskosten_wijzigingslog
  after insert or update or delete on public.verblijfskosten
  for each row execute function public.log_wijziging();

alter table public.verblijfskosten enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'verblijfskosten'
      and policyname = 'verblijfskosten_lezen'
  ) then
    create policy verblijfskosten_lezen on public.verblijfskosten
      for select to authenticated
      using (medewerker_id = public.huidig_profiel_id() or public.is_beheerder());
  end if;

  -- Een medewerker voegt alleen eigen, nog niet betaalde declaraties toe.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'verblijfskosten'
      and policyname = 'verblijfskosten_toevoegen'
  ) then
    create policy verblijfskosten_toevoegen on public.verblijfskosten
      for insert to authenticated
      with check (
        (medewerker_id = public.huidig_profiel_id() and betaald_op is null)
        or public.is_beheerder()
      );
  end if;

  -- Wijzigen zolang er niet is betaald, en niet zelf op betaald zetten.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'verblijfskosten'
      and policyname = 'verblijfskosten_bijwerken'
  ) then
    create policy verblijfskosten_bijwerken on public.verblijfskosten
      for update to authenticated
      using (
        (medewerker_id = public.huidig_profiel_id() and betaald_op is null)
        or public.is_beheerder()
      )
      with check (
        (medewerker_id = public.huidig_profiel_id() and betaald_op is null)
        or public.is_beheerder()
      );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'verblijfskosten'
      and policyname = 'verblijfskosten_verwijderen'
  ) then
    create policy verblijfskosten_verwijderen on public.verblijfskosten
      for delete to authenticated
      using (
        (medewerker_id = public.huidig_profiel_id() and betaald_op is null)
        or public.is_beheerder()
      );
  end if;
end
$$;

-- Supabase laten weten dat er een tabel bij is.
notify pgrst, 'reload schema';

-- ============================================================================
-- UIT: 20261116090000_weekmail_pogingen.sql
-- ============================================================================

-- De automatische pogingen van de weekmail (SPEC.md 4.13 en 6.6).
--
-- Elke keer dat Vercel het portaal aanroept voor de weekmail, komt hier een
-- regel bij met het tijdstip en de uitkomst. In Beheer staat zo wat er op
-- maandag en dinsdag is gebeurd, ook als de logboeken van Vercel al weg zijn.
-- Er staan geen namen of adressen in, alleen een uitkomst en zo nodig een
-- foutmelding zonder persoonsgegevens.
--
-- Beveiliging:
-- - alleen de beheerder kan de pogingen lezen;
-- - niemand kan er met een gewone inlog in schrijven: alleen de server, met
--   de geheime sleutel, legt een poging vast.
--
-- Dit bestand kan zonder fout een tweede keer draaien.

create table if not exists public.weekmail_pogingen (
  id                 uuid primary key default gen_random_uuid(),
  -- ISO-week van de aanroep, bijvoorbeeld '2026-W47'.
  week               text not null check (week ~ '^\d{4}-W\d{2}$'),
  uitkomst           text not null check (
                       uitkomst in ('verstuurd', 'al-verstuurd', 'buiten-venster',
                                    'niet-ingesteld', 'fout')
                     ),
  melding            text,
  aantal_trainingen  integer check (aantal_trainingen >= 0),
  aangemaakt_op      timestamptz not null default now(),
  gewijzigd_op       timestamptz
);

comment on table public.weekmail_pogingen is
  'Automatische pogingen van de weekmail, met hun uitkomst (SPEC.md 4.13).';

create index if not exists weekmail_pogingen_aangemaakt_op_idx
  on public.weekmail_pogingen (aangemaakt_op desc);

create or replace trigger weekmail_pogingen_gewijzigd_op
  before update on public.weekmail_pogingen
  for each row execute function public.zet_gewijzigd_op();

alter table public.weekmail_pogingen enable row level security;

do $$
begin
  -- Alleen lezen, en alleen de beheerder. Er is bewust geen regel om toe te
  -- voegen, te wijzigen of te verwijderen: dat doet alleen de server.
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'weekmail_pogingen'
      and policyname = 'weekmail_pogingen_lezen'
  ) then
    create policy weekmail_pogingen_lezen on public.weekmail_pogingen
      for select to authenticated
      using (public.is_beheerder());
  end if;
end
$$;

-- Supabase laten weten dat er een tabel bij is.
notify pgrst, 'reload schema';
