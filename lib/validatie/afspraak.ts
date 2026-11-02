import { z } from "zod";

/**
 * Validatie van het afspraakformulier (SPEC.md 6.2). Wordt zowel in de browser
 * gebruikt door react-hook-form als opnieuw in de server action — invoer die
 * van de client komt wordt nooit vertrouwd.
 *
 * Alle meldingen in het Nederlands.
 */

const isoDatum = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Kies een geldige datum.");

const vrijeTekst = z
  .string()
  .trim()
  .max(2000, "Deze tekst is te lang; maximaal 2000 tekens.");

/**
 * Leest een aantal uren zoals het invoerveld het aanlevert: "2,5" en "2.5"
 * worden allebei 2,5. Een leeg veld geeft `null`, onzin geeft `NaN`.
 */
export function leesUren(tekst: string | undefined): number | null {
  const schoon = (tekst ?? "").trim().replace(",", ".");
  if (schoon === "") return null;
  return Number(schoon);
}

/** Wat het formulier van de gekozen soort moet weten. */
export interface SoortRegels {
  /** De medewerker vult de uren zelf in; er hoort geen school bij. */
  handmatigeUren: boolean;
  /** De uren tellen mee als gewerkte tijd. Uit bij "Niet beschikbaar". */
  teltAlsWerktijd: boolean;
}

/**
 * Het afspraakformulier van de medewerker.
 *
 * Bij een training of observatie staan de uren hier bewust niet in: die leidt
 * de server af uit de activiteitsoort. Reistijd komt uit de ritten. Wat de
 * browser daarover zou meesturen wordt genegeerd, zodat een medewerker de
 * urenregistratie niet kan sturen.
 *
 * Bij soorten als Literatuurstudie, Overig en Niet beschikbaar vult de
 * medewerker de uren wél zelf in. Daar hoort geen school bij, maar wel een
 * datum.
 *
 * Welke velden verplicht zijn hangt dus af van de soort. Die geeft je mee: in
 * de browser de gekozen soort, op de server opnieuw de soort uit de database.
 *
 * De datum mag bij trainingen leeg zijn. Dat betekent "nog in te plannen": met
 * de school afgesproken, maar er staat nog geen dag voor.
 */
export function afspraakSchemaVoor(soort?: SoortRegels) {
  const eigenUren = soort?.handmatigeUren ?? false;
  // Bij "Niet beschikbaar" mag het aantal uren leeg blijven: het telt niet mee.
  const urenVerplicht = eigenUren && (soort?.teltAlsWerktijd ?? true);

  return (
    z
      .object({
        id: z.string().optional(),
        // Leeg bij soorten zonder school; zie de controle hieronder.
        klantId: z.string(),
        contactpersoonId: z.string().optional(),
        activiteitsoortId: z.string().min(1, "Kies een soort afspraak."),
        titel: z
          .string()
          .trim()
          .min(
            1,
            eigenUren
              ? "Vul een omschrijving in."
              : "Vul de naam van de training in.",
          )
          .max(200, "Deze tekst is te lang; maximaal 200 tekens."),
        datum: z.union([isoDatum, z.literal("")]),
        dagdelen: z
          .array(z.enum(["ochtend", "middag", "anders"]))
          .min(1, "Kies minstens één dagdeel."),
        andersOmschrijving: z.string().trim().max(200).optional(),
        starttijd: z.string().optional(),
        eindtijd: z.string().optional(),
        afsprakenMetKlant: vrijeTekst.optional(),
        notitie: vrijeTekst.optional(),
        // Alleen bij zelf ingevulde uren; als tekst, zie `leesUren`.
        uren: z.string().optional(),
        voltooid: z.boolean(),
      })
      // "Anders, namelijk" is verplicht zodra "Anders" is aangevinkt.
      .refine(
        (waarden) =>
          !waarden.dagdelen.includes("anders") ||
          (waarden.andersOmschrijving?.length ?? 0) > 0,
        {
          message: "Vul in wat de afwijkende tijd is.",
          path: ["andersOmschrijving"],
        },
      )
      .refine(
        (waarden) =>
          !waarden.starttijd ||
          !waarden.eindtijd ||
          waarden.eindtijd > waarden.starttijd,
        {
          message: "De eindtijd moet na de starttijd liggen.",
          path: ["eindtijd"],
        },
      )
      // Zonder datum valt er niets af te vinken als voltooid.
      .refine((waarden) => !waarden.voltooid || waarden.datum !== "", {
        message: "Vul eerst een datum in voordat je de training afvinkt.",
        path: ["datum"],
      })
      // Een training of observatie hoort bij een school.
      .refine((waarden) => eigenUren || waarden.klantId.length > 0, {
        message: "Kies een school.",
        path: ["klantId"],
      })
      // Zelf ingevulde uren horen bij een dag. "Nog in te plannen" bestaat
      // alleen voor trainingen die met een school zijn afgesproken.
      .refine((waarden) => !eigenUren || waarden.datum !== "", {
        message: "Kies een datum.",
        path: ["datum"],
      })
      .refine(
        (waarden) => {
          if (!eigenUren) return true;
          const uren = leesUren(waarden.uren);
          if (uren === null) return !urenVerplicht;
          return uren > 0 && uren <= 24;
        },
        {
          message: urenVerplicht
            ? "Vul het aantal uren in: meer dan 0 en hooguit 24."
            : "Vul een aantal uren tussen 0 en 24 in, of laat het veld leeg.",
          path: ["uren"],
        },
      )
  );
}

/** Het schema zonder gekozen soort; bepaalt de vorm van het formulier. */
export const afspraakSchema = afspraakSchemaVoor();

/** Trainingen in één keer aan een school hangen, zonder datum. */
/** Een afspraak verplaatsen naar een andere datum (SPEC.md 6.2). */
export const verplaatsSchema = z.object({
  afspraakId: z.uuid("Deze afspraak is niet gevonden."),
  datum: isoDatum,
});

export const afgesprokenTrainingenSchema = z.object({
  klantId: z.string().min(1, "Kies een school."),
  activiteitsoortIds: z
    .array(z.string().min(1))
    .min(1, "Kies minstens één soort training."),
});

/** Beheer: een soort training aanmaken of wijzigen (SPEC.md 4.5). */
export const activiteitsoortSchema = z.object({
  id: z.string().optional(),
  naam: z
    .string()
    .trim()
    .min(1, "Vul een naam in.")
    .max(100, "De naam is te lang."),
  urenOpLocatie: z.coerce
    .number({ message: "Vul de uren op locatie in." })
    .min(0, "Uren kunnen niet negatief zijn.")
    .max(24, "Meer dan 24 uur op één dag kan niet."),
  urenVoorbereiding: z.coerce
    .number({ message: "Vul de voorbereidingsuren in." })
    .min(0, "Uren kunnen niet negatief zijn.")
    .max(24, "Meer dan 24 uur op één dag kan niet."),
  kleur: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Kies een kleur.")
    .default("#3b82f6"),
  volgorde: z.coerce.number().int().min(0).max(999).default(0),
  actief: z.boolean().default(true),
  // De medewerker vult de uren zelf in, zoals bij Literatuurstudie. Dan gelden
  // de twee urenvelden hierboven niet.
  handmatigeUren: z.boolean().default(false),
  // Onder welke categorie de zelf ingevulde uren in de urenlijst komen.
  urencategorie: z
    .enum(["inlezen_trainingen", "literatuur_lezen", "overleg", "overig"], {
      message: "Kies waar de uren onder vallen.",
    })
    .optional(),
  // Uit bij bijvoorbeeld "Niet beschikbaar": wel in de agenda, geen werktijd.
  teltAlsWerktijd: z.boolean().default(true),
});

export type ActiviteitsoortFormulier = z.infer<typeof activiteitsoortSchema>;

export type AfspraakFormulier = z.infer<typeof afspraakSchema>;

export const klantSchema = z.object({
  naam: z
    .string()
    .trim()
    .min(1, "Vul de naam van de school in.")
    .max(200, "De naam is te lang."),
  plaats: z.string().trim().min(1, "Vul de plaats in.").max(100),
  adres: z.string().trim().max(200).optional(),
  postcode: z.string().trim().max(10).optional(),
  reistijdEnkelMinuten: z.coerce
    .number({ message: "Vul de reistijd in minuten in." })
    .int("Vul hele minuten in.")
    .min(0, "Reistijd kan niet negatief zijn.")
    .max(600, "Meer dan 600 minuten enkele reis lijkt een vergissing."),
  reisafstandEnkelKm: z.coerce
    .number({ message: "Vul de afstand in kilometers in." })
    .min(0, "Afstand kan niet negatief zijn.")
    .max(1000)
    .optional(),
  telefoonAlgemeen: z.string().trim().max(30).optional(),
  emailAlgemeen: z
    .union([z.literal(""), z.email("Vul een geldig e-mailadres in.")])
    .optional(),
  contactpersoonNaam: z.string().trim().max(100).optional(),
  contactpersoonFunctie: z.string().trim().max(100).optional(),
  contactpersoonEmail: z
    .union([z.literal(""), z.email("Vul een geldig e-mailadres in.")])
    .optional(),
});

export type KlantFormulier = z.infer<typeof klantSchema>;

export const urenregelSchema = z.object({
  datum: isoDatum,
  // Alleen de categorieën die de medewerker zelf boekt; op locatie en
  // voorbereiding volgen uit de afspraken en komen hier niet binnen.
  categorie: z.enum(
    [
      "inlezen_trainingen",
      "literatuur_lezen",
      "overleg",
      // Geen reistijd meer: die komt uit de ritten (SPEC.md 5.2).
      "overig",
    ],
    { message: "Kies een categorie." },
  ),
  uren: z.coerce
    .number({ message: "Vul een aantal uren in." })
    .min(0.01, "Vul een aantal uren groter dan nul in.")
    .max(24, "Meer dan 24 uur op één dag kan niet."),
  toelichting: z.string().trim().max(500).optional(),
});

export type UrenregelFormulier = z.infer<typeof urenregelSchema>;
