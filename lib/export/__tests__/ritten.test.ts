import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

import type { Rit } from "@/lib/data/types";
import {
  KOLOMKOPPEN,
  KOPREGEL,
  rittenBestandsnaam,
  rittenWerkboek,
  VERBLIJFSKOSTEN_KOPPEN,
  type RittenExport,
} from "../ritten";

/** Verzonnen ritten, zoals in de ontwikkelomgeving afgesproken (CLAUDE.md). */
function rit(velden: Partial<Rit>): Rit {
  return {
    id: "rit",
    medewerkerId: "proef",
    datum: "2026-10-05",
    doel: "Training bij een school",
    vanPlaats: "Thuis",
    naarPlaats: "Hengelo",
    heenEnTerug: true,
    kmEnkel: 23.4,
    vergoedingPerKm: 0.25,
    reisduurEnkelMinuten: 25,
    afwijkendeReistijdMinuten: null,
    aangemaaktOp: "2026-10-05T08:00:00Z",
    ...velden,
  };
}

const INVOER: RittenExport = {
  maand: "2026-10",
  naam: "Proef Medewerker",
  thuisadres: "Voorbeeldstraat 1, 1234 AB Proefdorp",
  ritten: [
    rit({ id: "1" }),
    rit({ id: "2", datum: "2026-10-12", naarPlaats: "Zwolle", heenEnTerug: false, kmEnkel: 10.1 }),
    rit({ id: "3", datum: "2026-10-19", naarPlaats: "Zwolle", heenEnTerug: false, kmEnkel: 10.1 }),
  ],
  huidigeVergoeding: 0.25,
  eigenReistijdUrenPerDag: 2.0,
  verblijfskosten: [],
  vandaag: "2026-10-20",
};

/** Schrijft het werkboek weg en leest het terug, zoals Excel het zou openen. */
async function heenEnWeer(invoer: RittenExport) {
  const inhoud = await rittenWerkboek(invoer).xlsx.writeBuffer();
  const terug = new ExcelJS.Workbook();
  await terug.xlsx.load(inhoud as ArrayBuffer);
  return terug.worksheets[0];
}

describe("Excel met ritten (SPEC.md 6.7)", () => {
  it("noemt maand, periode, medewerker, thuisadres en vergoeding bovenaan", async () => {
    const blad = await heenEnWeer(INVOER);
    expect(blad.name).toBe("Ritten oktober 2026");
    expect(blad.getCell("A1").value).toBe("Rittenregistratie oktober 2026");
    // Oktober 2026 liep nog van de 21e tot en met de 20e.
    expect(blad.getCell("A2").value).toBe("Periode");
    expect(blad.getCell("B2").value).toBe("21-09-2026 t/m 20-10-2026");
    expect(blad.getCell("B3").value).toBe("Proef Medewerker");
    expect(blad.getCell("B4").value).toBe("Voorbeeldstraat 1, 1234 AB Proefdorp");
    expect(String(blad.getCell("B5").value)).toMatch(/^€\s0,25 per km$/);
    expect(blad.getCell("B6").value).toBe("20-10-2026");
  });

  it("zet de kolomkoppen op de afgesproken regel", async () => {
    const blad = await heenEnWeer(INVOER);
    const koppen = (blad.getRow(KOPREGEL).values as unknown[]).slice(1);
    expect(koppen).toEqual([...KOLOMKOPPEN]);
  });

  it("zet per rit de kilometers en het bedrag als getal", async () => {
    const blad = await heenEnWeer(INVOER);
    const eerste = blad.getRow(KOPREGEL + 1);
    expect(eerste.getCell(1).value).toEqual(new Date(Date.UTC(2026, 9, 5)));
    expect(eerste.getCell(1).numFmt).toBe("dd-mm-yyyy");
    expect(eerste.getCell(3).value).toBe("Thuis");
    expect(eerste.getCell(5).value).toBe("ja");
    expect(eerste.getCell(6).value).toBe(23.4);
    expect(eerste.getCell(7).value).toBe(46.8);
    expect(eerste.getCell(8).value).toBe(0.25);
    expect(eerste.getCell(9).value).toBe(11.7);
    expect(eerste.getCell(9).numFmt).toBe('"€" #,##0.00');
  });

  it("telt onderaan de kilometers en de bedragen op", async () => {
    const blad = await heenEnWeer(INVOER);
    const totaal = blad.getRow(KOPREGEL + 4);
    expect(totaal.getCell(2).value).toBe("Totaal oktober 2026 (3 ritten)");
    expect(totaal.getCell(7).value).toMatchObject({
      formula: `SUM(G${KOPREGEL + 1}:G${KOPREGEL + 3})`,
      result: 67,
    });
    // 11,70 + 2,53 + 2,53: de som van de afgeronde ritbedragen (SPEC.md 5.7).
    expect(totaal.getCell(9).value).toMatchObject({
      formula: `SUM(I${KOPREGEL + 1}:I${KOPREGEL + 3})`,
      result: 16.76,
    });
  });

  it("zet per rit de reistijd in uren, en of die is aangepast", async () => {
    const blad = await heenEnWeer({
      ...INVOER,
      ritten: [
        rit({ id: "1", reisduurEnkelMinuten: 45 }), // heen en terug: 1,50
        rit({ id: "2", afwijkendeReistijdMinuten: 165 }), // 2,75
        rit({ id: "3", reisduurEnkelMinuten: null }),
      ],
    });
    expect(blad.getRow(KOPREGEL + 1).getCell(10).value).toBe(1.5);
    expect(blad.getRow(KOPREGEL + 1).getCell(11).value).toBe("nee");
    expect(blad.getRow(KOPREGEL + 2).getCell(10).value).toBe(2.75);
    expect(blad.getRow(KOPREGEL + 2).getCell(11).value).toBe("ja");
    expect(blad.getRow(KOPREGEL + 3).getCell(10).value).toBeNull();
    expect(blad.getRow(KOPREGEL + 3).getCell(11).value).toBe("nog onbekend");
  });

  it("zet onder de tabel wat van de reistijd als werktijd telt", async () => {
    const blad = await heenEnWeer({
      ...INVOER,
      ritten: [
        // Twee dagen met elk 2 × 90 minuten: per dag 3,00 − 2,00 = 1,00.
        rit({ id: "1", datum: "2026-10-05", reisduurEnkelMinuten: 90 }),
        rit({ id: "2", datum: "2026-10-06", reisduurEnkelMinuten: 90 }),
      ],
    });
    const totaal = blad.getRow(KOPREGEL + 3);
    expect(totaal.getCell(10).value).toMatchObject({
      formula: `SUM(J${KOPREGEL + 1}:J${KOPREGEL + 2})`,
      result: 6,
    });
    expect(blad.getRow(KOPREGEL + 5).getCell(2).value).toBe("Reistijd in totaal");
    expect(blad.getRow(KOPREGEL + 5).getCell(10).value).toBe(6);
    expect(blad.getRow(KOPREGEL + 6).getCell(10).value).toBe(4);
    expect(blad.getRow(KOPREGEL + 7).getCell(2).value).toBe(
      "Reistijd die als werktijd telt",
    );
    expect(blad.getRow(KOPREGEL + 7).getCell(10).value).toBe(2);
  });

  it("is ingesteld om op één A4 in de breedte te printen", async () => {
    const blad = await heenEnWeer(INVOER);
    expect(blad.pageSetup.paperSize).toBe(9);
    expect(blad.pageSetup.orientation).toBe("landscape");
    expect(blad.pageSetup.fitToWidth).toBe(1);
  });

  it("meldt een maand zonder ritten in plaats van een lege tabel", async () => {
    const blad = await heenEnWeer({ ...INVOER, ritten: [] });
    expect(blad.getRow(KOPREGEL + 1).getCell(2).value).toBe(
      "Geen ritten in oktober 2026.",
    );
  });

  it("zegt het als de vergoeding binnen de maand verschilt", async () => {
    const blad = await heenEnWeer({
      ...INVOER,
      ritten: [rit({ id: "a", vergoedingPerKm: 0.23 }), rit({ id: "b" })],
    });
    expect(blad.getCell("B5").value).toBe(
      "verschilt per rit, zie de kolom Vergoeding per km",
    );
  });

  it("zet de verblijfskosten op een eigen blad, met een totaal", async () => {
    const inhoud = await rittenWerkboek({
      ...INVOER,
      verblijfskosten: [
        {
          id: "v1",
          medewerkerId: "proef",
          datum: "2026-10-20",
          omschrijving: "Hotel, 1 nacht",
          bedrag: 89.5,
          doel: "Tweedaagse training",
          betaaldOp: "2026-10-25",
          aangemaaktOp: "2026-10-20T20:00:00Z",
        },
        {
          id: "v2",
          medewerkerId: "proef",
          datum: "2026-10-21",
          omschrijving: "Hotel, 1 nacht",
          bedrag: 92.35,
          doel: "Tweedaagse training",
          betaaldOp: null,
          aangemaaktOp: "2026-10-21T20:00:00Z",
        },
      ],
    }).xlsx.writeBuffer();
    const terug = new ExcelJS.Workbook();
    await terug.xlsx.load(inhoud as ArrayBuffer);
    const blad = terug.worksheets[1];
    expect(blad.name).toBe("Verblijfskosten oktober 2026");
    expect(blad.getCell("B3").value).toBe("21-09-2026 t/m 20-10-2026");
    expect((blad.getRow(4).values as unknown[]).slice(1)).toEqual([...VERBLIJFSKOSTEN_KOPPEN]);
    expect(blad.getRow(5).getCell(4).value).toBe(89.5);
    expect(blad.getRow(6).getCell(5).value).toBe("nog niet");
    expect(blad.getRow(7).getCell(4).value).toMatchObject({
      formula: "SUM(D5:D6)",
      result: 181.85,
    });
  });

  it("meldt een maand zonder verblijfskosten op het tweede blad", async () => {
    const blad = (await (async () => {
      const inhoud = await rittenWerkboek(INVOER).xlsx.writeBuffer();
      const terug = new ExcelJS.Workbook();
      await terug.xlsx.load(inhoud as ArrayBuffer);
      return terug.worksheets[1];
    })());
    expect(blad.getCell("B5").value).toBe("Geen verblijfskosten in oktober 2026.");
  });

  it("maakt een bestandsnaam zonder spaties of accenten", () => {
    expect(rittenBestandsnaam("2026-10", "Zoë van den Berg")).toBe(
      "ritten-2026-10-zoe-van-den-berg.xlsx",
    );
  });
});
