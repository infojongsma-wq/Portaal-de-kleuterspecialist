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
