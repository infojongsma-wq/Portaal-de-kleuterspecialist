import type { SupabaseClient } from "@supabase/supabase-js";

import { leesTrainingsboekhouding } from "@/lib/data/trainingen";
import {
  naarActiviteitsoort,
  naarAfspraak,
  naarKlant,
  naarProfiel,
  type Rij,
} from "@/lib/data/werkset";
import {
  aantalTrainingen,
  gedaneTrainingen,
  voorDeWeekmail,
} from "@/lib/trainingen/gedaan";
import { weekmailBericht } from "./bericht";
import { mailFoutMelding, mailInstellingen, verstuurMail } from "./smtp";
import { vanafMaandag, weekInNederland } from "./tijd";

/**
 * De weekmail samenstellen, versturen en vastleggen (SPEC.md 4.13 en 6.6).
 *
 * Werkt met de verbinding die je meegeeft: die met de geheime sleutel voor de
 * vaste mail op maandagochtend, of die van de ingelogde beheerder voor de
 * knop "Nu versturen". In beide gevallen ziet de verbinding de afspraken van
 * alle medewerkers.
 *
 * Volgorde, zodat er geen twee vaste mails in een week gaan en een mislukte
 * mail niets kwijtraakt:
 *  1. een rij in `weekmails` maken. Voor de vaste mail kan dat één keer per
 *     week; een tweede poging stuit op de unieke index en stopt hier. Staat
 *     die rij er al langer dan tien minuten zonder dat de mail is verzonden,
 *     dan is die poging halverwege gestrand; dan gaat de rij weg en volgt een
 *     nieuwe poging;
 *  2. de mail versturen. Mislukt dat, dan gaat de rij weer weg en kan het
 *     opnieuw;
 *  3. vastleggen welke trainingen erin stonden.
 *
 * De vaste mail gaat ook niet als de beheerder vanaf maandag 08:00 al zelf op
 * de knop heeft gedrukt: dan is de weekmail van die week er al.
 */

export type WeekmailUitkomst =
  | { status: "verstuurd"; aantal: number }
  | { status: "al-verstuurd" }
  | { status: "niet-ingesteld"; ontbreekt: string[] }
  | { status: "fout"; melding: string };

/** Na zoveel minuten zonder verzonden mail geldt een vaste weekmail als gestrand. */
const GESTRAND_NA_MINUTEN = 10;

/** Postgres en PostgREST zeggen allebei op hun eigen manier "deze tabel bestaat niet". */
function tabelOntbreekt(code: string | undefined): boolean {
  return code === "42P01" || code === "PGRST205";
}

const TABELLEN_ONTBREKEN: WeekmailUitkomst = {
  status: "fout",
  melding:
    "De tabellen voor de weekmail staan nog niet in de database. Draai de SQL uit PUBLICEREN.md, stap 4e.",
};

/** Is de weekmail van deze week al verzonden, automatisch of met de knop vanaf maandag 08:00? */
async function weekAlGedaan(supabase: SupabaseClient, week: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("weekmails")
    .select("automatisch, verzonden_op")
    .eq("week", week)
    .not("verzonden_op", "is", null);
  // Lukt deze vraag niet, dan volgt de fout vanzelf bij het vastleggen.
  if (error || !data) return false;
  return data.some(
    (rij) => rij.automatisch === true || vanafMaandag(new Date(String(rij.verzonden_op))),
  );
}

/**
 * Haalt de vaste mail van deze week weg als die halverwege is gestrand: nog
 * niet verzonden en ouder dan tien minuten. Geeft `true` als er een nieuwe
 * poging kan komen.
 */
async function geefGestrandePogingVrij(
  supabase: SupabaseClient,
  week: string,
  nu: Date,
): Promise<boolean> {
  const { data } = await supabase
    .from("weekmails")
    .select("id, verzonden_op, aangemaakt_op")
    .eq("week", week)
    .eq("automatisch", true)
    .maybeSingle();
  if (!data || data.verzonden_op !== null) return false;

  const leeftijdInMinuten =
    (nu.getTime() - new Date(String(data.aangemaakt_op)).getTime()) / 60_000;
  if (!(leeftijdInMinuten >= GESTRAND_NA_MINUTEN)) return false;

  const { error } = await supabase
    .from("weekmails")
    .delete()
    .eq("id", data.id)
    .is("verzonden_op", null);
  return !error;
}

export async function verstuurWeekmail(
  supabase: SupabaseClient,
  opties: { automatisch: boolean; nu: Date },
): Promise<WeekmailUitkomst> {
  const { instellingen, ontbreekt } = mailInstellingen();
  if (!instellingen) return { status: "niet-ingesteld", ontbreekt };

  const week = weekInNederland(opties.nu);
  if (opties.automatisch && (await weekAlGedaan(supabase, week))) {
    return { status: "al-verstuurd" };
  }

  let gegevens;
  try {
    gegevens = await Promise.all([
      supabase.from("profielen").select("*"),
      supabase.from("klanten").select("*"),
      supabase.from("activiteitsoorten").select("*"),
      supabase.from("afspraken").select("*").eq("status", "voltooid"),
      leesTrainingsboekhouding(supabase),
    ]);
  } catch (fout) {
    return {
      status: "fout",
      melding:
        fout instanceof Error ? fout.message : "De gegevens konden niet worden opgehaald.",
    };
  }
  const [profielen, klanten, soorten, afspraken, boekhouding] = gegevens;

  const leesFout = [profielen.error, klanten.error, soorten.error, afspraken.error].find(
    Boolean,
  );
  if (leesFout) {
    return {
      status: "fout",
      melding: `De gegevens konden niet worden opgehaald (${leesFout.code ?? "onbekend"}).`,
    };
  }
  if (!boekhouding.beschikbaar) return TABELLEN_ONTBREKEN;

  const lijst = gedaneTrainingen({
    afspraken: (afspraken.data ?? []).map((rij) => naarAfspraak(rij as Rij)),
    klanten: (klanten.data ?? []).map((rij) => naarKlant(rij as Rij)),
    soorten: (soorten.data ?? []).map((rij) => naarActiviteitsoort(rij as Rij)),
    medewerkers: (profielen.data ?? []).map((rij) => {
      const profiel = naarProfiel(rij as Rij);
      return {
        id: profiel.id,
        naam: `${profiel.voornaam} ${profiel.achternaam}`.trim(),
        actief: profiel.actief,
        rol: profiel.rol,
      };
    }),
    facturen: boekhouding.facturen,
    gemeld: boekhouding.gemeld,
  });
  const nieuw = voorDeWeekmail(lijst);
  const aantal = aantalTrainingen(nieuw);

  // 1. Vastleggen dat deze mail gaat.
  const leg = () =>
    supabase
      .from("weekmails")
      .insert({ week, automatisch: opties.automatisch })
      .select("id")
      .single();
  let { data: mail, error: claimFout } = await leg();

  if (
    claimFout?.code === "23505" &&
    (await geefGestrandePogingVrij(supabase, week, opties.nu))
  ) {
    ({ data: mail, error: claimFout } = await leg());
  }

  if (claimFout || !mail) {
    // Een andere poging is net bezig, of de mail van deze week is al weg.
    if (claimFout?.code === "23505") return { status: "al-verstuurd" };
    if (tabelOntbreekt(claimFout?.code)) return TABELLEN_ONTBREKEN;
    return {
      status: "fout",
      melding: `De weekmail kon niet worden vastgelegd (${claimFout?.code ?? "onbekend"}).`,
    };
  }

  // 2. Versturen.
  try {
    await verstuurMail(
      instellingen,
      weekmailBericht({
        nieuw,
        week,
        eerste: boekhouding.laatsteWeekmail === null,
      }),
    );
  } catch (fout) {
    await supabase.from("weekmails").delete().eq("id", mail.id);
    return { status: "fout", melding: mailFoutMelding(fout) };
  }

  // 3. Vastleggen wat erin stond. Mislukt dit, dan is de mail wel weg; de
  // trainingen staan dan volgende week nog een keer in de mail.
  const afspraakIds = nieuw.flatMap((medewerker) =>
    medewerker.trainingen.map((training) => training.afspraakId),
  );
  if (afspraakIds.length > 0) {
    await supabase.from("weekmail_trainingen").upsert(
      afspraakIds.map((afspraakId) => ({ weekmail_id: mail.id, afspraak_id: afspraakId })),
      { onConflict: "afspraak_id", ignoreDuplicates: true },
    );
  }
  await supabase
    .from("weekmails")
    .update({ verzonden_op: opties.nu.toISOString(), aantal_trainingen: aantal })
    .eq("id", mail.id);

  return { status: "verstuurd", aantal };
}
