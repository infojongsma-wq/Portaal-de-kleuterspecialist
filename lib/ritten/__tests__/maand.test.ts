import { describe, expect, it } from "vitest";

import {
  inMaand,
  isMaand,
  maandNaam,
  maandVan,
  periodeTekst,
  periodeVan,
  vandaagInNederland,
  verschuifMaand,
} from "../maand";

describe("maanden van de rittenregistratie", () => {
  it("herkent een geldige maand", () => {
    expect(isMaand("2026-10")).toBe(true);
    expect(isMaand("2026-13")).toBe(false);
    expect(isMaand("2026-1")).toBe(false);
    expect(isMaand(null)).toBe(false);
  });

  it("schuift over de jaargrens", () => {
    expect(verschuifMaand("2026-12", 1)).toBe("2027-01");
    expect(verschuifMaand("2027-01", -1)).toBe("2026-12");
  });

  it("geeft de maand een Nederlandse naam", () => {
    expect(maandNaam("2026-10")).toBe("oktober 2026");
  });

  it("een ritmaand loopt van de 21e van de vorige maand tot en met de 20e", () => {
    // November 2026 is 21 oktober tot en met 20 november.
    expect(inMaand("2026-10-20", "2026-11")).toBe(false);
    expect(inMaand("2026-10-21", "2026-11")).toBe(true);
    expect(inMaand("2026-11-01", "2026-11")).toBe(true);
    expect(inMaand("2026-11-20", "2026-11")).toBe(true);
    expect(inMaand("2026-11-21", "2026-11")).toBe(false);
  });

  it("de ritmaand van een datum, ook over de jaargrens", () => {
    expect(maandVan("2026-10-20")).toBe("2026-10");
    expect(maandVan("2026-10-21")).toBe("2026-11");
    expect(maandVan("2026-12-21")).toBe("2027-01");
    expect(maandVan("2026-12-31")).toBe("2027-01");
    expect(maandVan("2027-01-20")).toBe("2027-01");
    // Februari: de 21e tot en met de 28e of 29e hoort al bij maart.
    expect(maandVan("2028-02-29")).toBe("2028-03");
  });

  it("noemt de eerste en de laatste dag van een ritmaand", () => {
    expect(periodeVan("2026-11")).toEqual({ van: "2026-10-21", tot: "2026-11-20" });
    expect(periodeVan("2027-01")).toEqual({ van: "2026-12-21", tot: "2027-01-20" });
    expect(periodeTekst("2026-11")).toBe("21-10-2026 t/m 20-11-2026");
  });

  it("neemt de Nederlandse datum, ook als het in UTC nog gisteren is", () => {
    // 1 november 2026, 00:30 in Nederland = 31 oktober, 23:30 UTC.
    expect(vandaagInNederland(new Date("2026-10-31T23:30:00Z"))).toBe(
      "2026-11-01",
    );
    // Zomertijd: 1 juli 2026, 01:30 in Nederland = 30 juni, 23:30 UTC.
    expect(vandaagInNederland(new Date("2026-06-30T23:30:00Z"))).toBe(
      "2026-07-01",
    );
  });
});
