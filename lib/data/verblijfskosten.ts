import { cache } from "react";

import { supabaseServer } from "@/lib/supabase/server";
import type { Verblijfskosten } from "./types";
import { getal } from "./werkset";

/**
 * De verblijfskosten die de ingelogde gebruiker mag zien (SPEC.md 4.14). Row
 * Level Security bepaalt wat er terugkomt: een medewerker krijgt alleen de
 * eigen declaraties, de beheerder alles.
 *
 * Los van de werkset, net als de ritten. Bestaat de tabel nog niet, omdat de
 * SQL-stap nog niet is gedraaid, dan geeft dit `beschikbaar: false` en werkt
 * de rest gewoon door.
 */

export interface Verblijfskostenset {
  beschikbaar: boolean;
  declaraties: Verblijfskosten[];
}

type Rij = Record<string, unknown>;

function naarVerblijfskosten(rij: Rij): Verblijfskosten {
  return {
    id: rij.id as string,
    medewerkerId: rij.medewerker_id as string,
    datum: rij.datum as string,
    omschrijving: rij.omschrijving as string,
    bedrag: getal(rij.bedrag),
    doel: rij.doel as string,
    betaaldOp: (rij.betaald_op as string) ?? null,
    aangemaaktOp: rij.aangemaakt_op as string,
  };
}

/** Postgres en PostgREST zeggen allebei op hun eigen manier "deze tabel bestaat niet". */
function tabelOntbreekt(code: string | undefined): boolean {
  return code === "42P01" || code === "PGRST205";
}

export const verblijfskostenset = cache(async (): Promise<Verblijfskostenset> => {
  const supabase = await supabaseServer();
  const { data, error } = await supabase
    .from("verblijfskosten")
    .select("*")
    .order("datum")
    .order("aangemaakt_op");

  if (error) {
    if (tabelOntbreekt(error.code)) return { beschikbaar: false, declaraties: [] };
    throw new Error(`De verblijfskosten konden niet worden opgehaald: ${error.message}.`);
  }

  return { beschikbaar: true, declaraties: (data ?? []).map(naarVerblijfskosten) };
});
