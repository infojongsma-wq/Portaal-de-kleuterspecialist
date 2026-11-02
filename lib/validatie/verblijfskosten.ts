import { z } from "zod";

import { leesDecimaal } from "./rit";

/**
 * Een declaratie van verblijfskosten (SPEC.md 6.7). Wordt in de browser én
 * opnieuw in de server action gebruikt.
 */
export const verblijfskostenSchema = z
  .object({
    id: z.string().optional(),
    datum: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Kies een geldige datum."),
    omschrijving: z
      .string()
      .trim()
      .min(1, "Vul in waarvoor de kosten zijn, bijvoorbeeld: hotel, 1 nacht.")
      .max(200, "De omschrijving is te lang; maximaal 200 tekens."),
    // Als tekst, zoals het invoerveld hem aanlevert: "89,50" of "89.50".
    bedrag: z.string(),
    doel: z
      .string()
      .trim()
      .min(1, "Vul het doel in, bijvoorbeeld de training waarvoor je bleef overnachten.")
      .max(200, "Het doel is te lang; maximaal 200 tekens."),
  })
  .refine(
    (waarden) => {
      // Hele euro's, of met één of twee cijfers achter de komma.
      if (!/^\d+([.,]\d{1,2})?$/.test(waarden.bedrag.trim())) return false;
      const bedrag = leesDecimaal(waarden.bedrag);
      return bedrag !== null && bedrag > 0 && bedrag <= 10_000;
    },
    {
      message: "Vul een bedrag in euro's in, meer dan € 0 en met hooguit twee cijfers achter de komma.",
      path: ["bedrag"],
    },
  );

export type VerblijfskostenFormulier = z.infer<typeof verblijfskostenSchema>;

/** Het vinkje "Betaald" in Beheer (SPEC.md 6.6). */
export const betaaldVinkjeSchema = z.object({
  id: z.uuid("Deze declaratie is niet gevonden."),
  betaald: z.boolean(),
});
