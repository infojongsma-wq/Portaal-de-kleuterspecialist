import { describe, expect, it } from "vitest";

import {
  inMaand,
  isMaand,
  maandNaam,
  maandVan,
  periodeTekst,
  periodeVan,
  RITMAAND_IN_WOORDEN,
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

  it("een ritmaand loopt van de 16e van de vorige maand tot en met de 15e", () => {
    // Februari 2027 is 16 januari tot en met 15 februari.
    expect(inMaand("2027-01-15", "2027-02")).toBe(false);
    expect(inMaand("2027-01-16", "2027-02")).toBe(true);
    expect(inMaand("2027-02-01", "2027-02")).toBe(true);
    expect(inMaand("2027-02-15", "2027-02")).toBe(true);
    expect(inMaand("2027-02-16", "2027-02")).toBe(false);
    expect(RITMAAND_IN_WOORDEN).toBe("van de 16e van de vorige maand tot en met de 15e");
  });

  it("de ritmaand van een datum, ook over de jaargrens", () => {
    expect(maandVan("2026-12-15")).toBe("2026-12");
    expect(maandVan("2026-12-16")).toBe("2027-01");
    expect(maandVan("2026-12-31")).toBe("2027-01");
    expect(maandVan("2027-01-15")).toBe("2027-01");
    expect(maandVan("2027-01-16")).toBe("2027-02");
    // Februari: de 16e tot en met de 28e of 29e hoort al bij maart.
    expect(maandVan("2028-02-29")).toBe("2028-03");
  });

  it("november 2026 blijft zoals hij is uitbetaald: 21-10 t/m 20-11", () => {
    expect(periodeTekst("2026-11")).toBe("21-10-2026 t/m 20-11-2026");
    expect(maandVan("2026-10-20")).toBe("2026-10");
    expect(maandVan("2026-10-21")).toBe("2026-11");
    expect(maandVan("2026-11-16")).toBe("2026-11");
    expect(maandVan("2026-11-20")).toBe("2026-11");
  });

  it("de overgangsmaand december 2026 begint op 21-11, zodat geen rit dubbel telt", () => {
    expect(periodeVan("2026-12")).toEqual({ van: "2026-11-21", tot: "2026-12-15" });
    expect(periodeTekst("2026-12")).toBe("21-11-2026 t/m 15-12-2026");
    expect(maandVan("2026-11-21")).toBe("2026-12");
    expect(maandVan("2026-12-15")).toBe("2026-12");
  });

  it("de ritmaanden sluiten op elkaar aan: elke dag hoort bij precies één", () => {
    let datum = new Date(Date.UTC(2026, 8, 1));
    const einde = new Date(Date.UTC(2027, 3, 1));
    while (datum < einde) {
      const iso = datum.toISOString().slice(0, 10);
      const maand = maandVan(iso);
      const { van, tot } = periodeVan(maand);
      expect(iso >= van && iso <= tot, `${iso} in ${maand}`).toBe(true);
      datum = new Date(datum.getTime() + 86_400_000);
    }
  });

  it("noemt de eerste en de laatste dag van een ritmaand", () => {
    expect(periodeVan("2027-01")).toEqual({ van: "2026-12-16", tot: "2027-01-15" });
    expect(periodeTekst("2027-01")).toBe("16-12-2026 t/m 15-01-2027");
    expect(periodeVan("2026-10")).toEqual({ van: "2026-09-21", tot: "2026-10-20" });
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
