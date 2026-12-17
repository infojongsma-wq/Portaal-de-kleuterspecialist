import type { SupabaseClient } from "@supabase/supabase-js";

import {
  binnenWeekmailVenster,
  tijdstipInNederland,
  vanafMaandag,
  weekInNederland,
  weeknummerUit,
} from "./tijd";
import type { WeekmailUitkomst } from "./versturen";

/**
 * De automatische pogingen van de weekmail (SPEC.md 4.13 en 6.6). Elke keer
 * dat Vercel het portaal aanroept voor de weekmail, komt er een regel bij met
 * het tijdstip en de uitkomst. In Beheer staat daarmee wat er op maandag en
 * dinsdag is gebeurd, ook als de logboeken van Vercel al weg zijn.
 *
 * Er staan geen namen of adressen in: de meldingen komen uit
 * `mailFoutMelding`, die elk mailadres weglaat, of zijn foutcodes.
 */

export type PogingUitkomst =
  | "verstuurd"
  | "al-verstuurd"
  | "buiten-venster"
  | "niet-ingesteld"
  | "fout";

export interface WeekmailPoging {
  /** ISO-tijdstip van de aanroep. */
  tijdstip: string;
  week: string;
  uitkomst: PogingUitkomst;
  melding: string | null;
  aantalTrainingen: number | null;
}

/** Na zoveel dagen gaan oude regels weg; ze zijn dan niet meer nodig. */
const BEWAARTERMIJN_DAGEN = 90;

/** Wat er in de tabel komt bij een uitkomst van `verstuurWeekmail`. */
export function pogingVanUitkomst(
  uitkomst: WeekmailUitkomst,
): Pick<WeekmailPoging, "uitkomst" | "melding" | "aantalTrainingen"> {
  switch (uitkomst.status) {
    case "verstuurd":
      return { uitkomst: "verstuurd", melding: null, aantalTrainingen: uitkomst.aantal };
    case "al-verstuurd":
      return { uitkomst: "al-verstuurd", melding: null, aantalTrainingen: null };
    case "niet-ingesteld":
      return {
        uitkomst: "niet-ingesteld",
        melding: `In Vercel ontbreekt: ${uitkomst.ontbreekt.join(", ")}.`,
        aantalTrainingen: null,
      };
    case "fout":
      return { uitkomst: "fout", melding: uitkomst.melding, aantalTrainingen: null };
  }
}

/** Een poging in gewone taal, voor Beheer. `goed` is false als er iets mis is. */
export function pogingInWoorden(poging: WeekmailPoging): { tekst: string; goed: boolean } {
  switch (poging.uitkomst) {
    case "verstuurd": {
      const aantal = poging.aantalTrainingen ?? 0;
      return {
        tekst:
          aantal === 0
            ? "Verstuurd; er was niets nieuws."
            : `Verstuurd, met ${aantal === 1 ? "1 training" : `${aantal} trainingen`}.`,
        goed: true,
      };
    }
    case "al-verstuurd":
      return { tekst: "De weekmail van deze week was al weg; niets gedaan.", goed: true };
    case "buiten-venster":
      return { tekst: "Nog niet: de weekmail gaat vanaf maandag 08:00.", goed: true };
    case "niet-ingesteld":
      return {
        tekst: `Niet verstuurd: de weekmail is nog niet ingesteld. ${poging.melding ?? ""}`.trim(),
        goed: false,
      };
    case "fout":
      return {
        tekst: `Niet gelukt: ${poging.melding ?? "onbekende fout"} Het portaal probeert het opnieuw, tot en met dinsdag.`,
        goed: false,
      };
  }
}

/**
 * De pogingen die in Beheer staan: die van de laatste week waarin er een was,
 * de oudste bovenaan. Pure functie; de lijst mag in elke volgorde binnenkomen.
 */
export function pogingenVanLaatsteWeek(pogingen: WeekmailPoging[]): WeekmailPoging[] {
  if (pogingen.length === 0) return [];
  const opTijd = [...pogingen].sort((a, b) => a.tijdstip.localeCompare(b.tijdstip));
  const laatsteWeek = opTijd[opTijd.length - 1].week;
  return opTijd.filter((poging) => poging.week === laatsteWeek);
}

export interface PogingenOverzicht {
  kop: string;
  regels: { tijdstip: string; tekst: string; goed: boolean }[];
  /** Als Vercel deze week nog niet heeft aangeroepen, terwijl dat wel had gemoeten. */
  waarschuwing: string | null;
}

/**
 * Wat er in Beheer staat bij de weekmail: de pogingen van de laatste week,
 * en een waarschuwing als er na maandag 10:00 nog geen enkele aanroep van
 * Vercel is geweest. Dan zijn de vaste aanroepen in Vercel uitgevallen.
 */
export function pogingenOverzicht(pogingen: WeekmailPoging[], nu: Date): PogingenOverzicht {
  const laatste = pogingenVanLaatsteWeek(pogingen);
  const dezeWeek = weekInNederland(nu);
  const weekVanLaatste = laatste[0]?.week ?? null;

  const kop =
    weekVanLaatste === null
      ? "Automatische pogingen"
      : weekVanLaatste === dezeWeek
        ? "Automatische pogingen deze week"
        : `Automatische pogingen in week ${weeknummerUit(weekVanLaatste)}`;

  let waarschuwing: string | null = null;
  if (weekVanLaatste !== dezeWeek && vanafMaandag(nu, 10)) {
    waarschuwing = binnenWeekmailVenster(nu)
      ? "Vercel heeft het portaal deze week nog niet aangeroepen voor de weekmail. Dat hoort op maandag en dinsdag een paar keer te gebeuren. Blijft dit staan, kijk dan in Vercel bij Settings → Cron Jobs of /api/weekmail erbij staat en aanstaat."
      : "Vercel heeft het portaal deze week niet aangeroepen voor de weekmail. Kijk in Vercel bij Settings → Cron Jobs of /api/weekmail erbij staat en aanstaat. Met de knop hiernaast verstuur je de mail zelf.";
  }

  return {
    kop,
    regels: laatste.map((poging) => ({
      tijdstip: tijdstipInNederland(poging.tijdstip),
      ...pogingInWoorden(poging),
    })),
    waarschuwing,
  };
}

/**
 * Een poging vastleggen, met de verbinding met de geheime sleutel; een
 * medewerker of de beheerder kan hier niet in schrijven. Lukt het niet, dan
 * gaat de weekmail gewoon door: vastleggen is een hulpmiddel, geen
 * voorwaarde.
 */
export async function legPogingVast(
  supabase: SupabaseClient,
  poging: Omit<WeekmailPoging, "tijdstip"> & { nu: Date },
): Promise<void> {
  try {
    const { error } = await supabase.from("weekmail_pogingen").insert({
      week: poging.week,
      uitkomst: poging.uitkomst,
      melding: poging.melding,
      aantal_trainingen: poging.aantalTrainingen,
      aangemaakt_op: poging.nu.toISOString(),
    });
    if (error) {
      console.warn(`[weekmail] poging niet vastgelegd (${error.code ?? "onbekend"})`);
      return;
    }

    const grens = new Date(poging.nu.getTime() - BEWAARTERMIJN_DAGEN * 86_400_000);
    await supabase
      .from("weekmail_pogingen")
      .delete()
      .lt("aangemaakt_op", grens.toISOString());
  } catch {
    console.warn("[weekmail] poging niet vastgelegd");
  }
}

/** Postgres en PostgREST zeggen allebei op hun eigen manier "deze tabel bestaat niet". */
function tabelOntbreekt(code: string | undefined): boolean {
  return code === "42P01" || code === "PGRST205";
}

/**
 * De laatste pogingen lezen, voor Beheer. `beschikbaar` is false zolang de SQL
 * van PUBLICEREN.md stap 4h nog niet is gedraaid.
 */
export async function leesPogingen(
  supabase: SupabaseClient,
): Promise<{ beschikbaar: boolean; pogingen: WeekmailPoging[] }> {
  const { data, error } = await supabase
    .from("weekmail_pogingen")
    .select("week, uitkomst, melding, aantal_trainingen, aangemaakt_op")
    .order("aangemaakt_op", { ascending: false })
    .limit(30);

  if (error) {
    if (tabelOntbreekt(error.code)) return { beschikbaar: false, pogingen: [] };
    throw new Error(`De pogingen van de weekmail konden niet worden opgehaald: ${error.message}.`);
  }

  return {
    beschikbaar: true,
    pogingen: (data ?? []).map((rij) => ({
      tijdstip: String(rij.aangemaakt_op),
      week: String(rij.week),
      uitkomst: rij.uitkomst as PogingUitkomst,
      melding: (rij.melding as string | null) ?? null,
      aantalTrainingen:
        rij.aantal_trainingen === null ? null : Number(rij.aantal_trainingen),
    })),
  };
}
