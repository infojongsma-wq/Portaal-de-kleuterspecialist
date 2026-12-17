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
