import { describe, expect, it } from "vitest";

import type { Verblijfskosten } from "@/lib/data/types";
import { verblijfskostenSchema } from "@/lib/validatie/verblijfskosten";
import { verblijfskostenPerMedewerker, verblijfskostenTotaal } from "../verblijfskosten";

/** Verzonnen declaraties (CLAUDE.md). */
function declaratie(velden: Partial<Verblijfskosten>): Verblijfskosten {
  return {
    id: "d",
    medewerkerId: "a",
    datum: "2026-10-20",
    omschrijving: "Hotel, 1 nacht",
    bedrag: 89.5,
    doel: "Tweedaagse training",
    betaaldOp: null,
    aangemaaktOp: "2026-10-20T20:00:00Z",
    ...velden,
  };
}

const MEDEWERKERS = [
  { id: "b", naam: "Proef Bakker", actief: true, rol: "medewerker" },
  { id: "a", naam: "Proef Aalders", actief: true, rol: "medewerker" },
  { id: "z", naam: "Proef Beheer", actief: true, rol: "beheerder" },
];

describe("verblijfskosten (SPEC.md 6.6 en 6.7)", () => {
  it("telt de bedragen op tot op de cent", () => {
    expect(
      verblijfskostenTotaal([{ bedrag: 89.5 }, { bedrag: 12.35 }, { bedrag: 0.1 }]),
    ).toBe(101.95);
    expect(verblijfskostenTotaal([])).toBe(0);
  });

  it("zet per medewerker de nieuwste bovenaan", () => {
    const lijst = verblijfskostenPerMedewerker(
      [
        declaratie({ id: "1", datum: "2026-09-01" }),
        declaratie({ id: "2", datum: "2026-10-15" }),
        declaratie({ id: "3", medewerkerId: "z" }),
      ],
      MEDEWERKERS,
    );
    expect(lijst.map((regel) => regel.naam)).toEqual([
      "Proef Aalders",
      "Proef Bakker",
      "Proef Beheer",
    ]);
    expect(lijst[0].declaraties.map((d) => d.id)).toEqual(["2", "1"]);
  });

  it("toont de beheerder alleen met eigen declaraties", () => {
    const lijst = verblijfskostenPerMedewerker([], MEDEWERKERS);
    expect(lijst.map((regel) => regel.naam)).toEqual(["Proef Aalders", "Proef Bakker"]);
  });

  it("accepteert een bedrag met komma of punt en hooguit twee decimalen", () => {
    const basis = { datum: "2026-10-20", omschrijving: "Hotel", doel: "Training" };
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "89,50" }).success).toBe(true);
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "89.5" }).success).toBe(true);
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "90" }).success).toBe(true);
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "89,555" }).success).toBe(false);
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "0" }).success).toBe(false);
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "€ 90" }).success).toBe(false);
    expect(verblijfskostenSchema.safeParse({ ...basis, bedrag: "" }).success).toBe(false);
  });
});
