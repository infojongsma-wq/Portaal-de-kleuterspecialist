import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import {
  pogingenOverzicht,
  pogingenVanLaatsteWeek,
  pogingInWoorden,
  pogingVanUitkomst,
  type WeekmailPoging,
} from "../pogingen";
import { binnenWeekmailVenster, tijdstipInNederland } from "../tijd";

function poging(tijdstip: string, uitkomst: WeekmailPoging["uitkomst"], extra: Partial<WeekmailPoging> = {}): WeekmailPoging {
  return { tijdstip, week: "2026-W47", uitkomst, melding: null, aantalTrainingen: null, ...extra };
}

describe("de pogingen van de weekmail (SPEC.md 4.13 en 6.6)", () => {
  it("legt de uitkomst vast zoals hij uit het versturen komt", () => {
    expect(pogingVanUitkomst({ status: "verstuurd", aantal: 3 })).toEqual({
      uitkomst: "verstuurd", melding: null, aantalTrainingen: 3,
    });
    expect(pogingVanUitkomst({ status: "fout", melding: "De mailserver weigert de inlog." })).toEqual({
      uitkomst: "fout", melding: "De mailserver weigert de inlog.", aantalTrainingen: null,
    });
    expect(pogingVanUitkomst({ status: "niet-ingesteld", ontbreekt: ["SMTP_HOST"] }).melding).toBe(
      "In Vercel ontbreekt: SMTP_HOST.",
    );
  });

  it("zegt in gewone taal wat er gebeurde", () => {
    expect(pogingInWoorden(poging("x", "verstuurd", { aantalTrainingen: 1 }))).toEqual({
      tekst: "Verstuurd, met 1 training.", goed: true,
    });
    expect(pogingInWoorden(poging("x", "verstuurd", { aantalTrainingen: 0 })).tekst).toBe(
      "Verstuurd; er was niets nieuws.",
    );
    expect(pogingInWoorden(poging("x", "buiten-venster")).goed).toBe(true);
    const fout = pogingInWoorden(poging("x", "fout", { melding: "De mailserver weigert de mail zelf." }));
    expect(fout.goed).toBe(false);
    expect(fout.tekst).toContain("De mailserver weigert de mail zelf.");
    expect(fout.tekst).toContain("opnieuw");
  });

  it("toont alleen de laatste week, de oudste poging bovenaan", () => {
    const lijst = [
      poging("2026-11-17T09:00:00Z", "al-verstuurd"),
      poging("2026-11-16T07:10:00Z", "verstuurd", { aantalTrainingen: 2 }),
      poging("2026-11-10T07:10:00Z", "fout", { week: "2026-W46" }),
      poging("2026-11-16T06:20:00Z", "buiten-venster"),
    ];
    expect(pogingenVanLaatsteWeek(lijst).map((p) => p.tijdstip)).toEqual([
      "2026-11-16T06:20:00Z",
      "2026-11-16T07:10:00Z",
      "2026-11-17T09:00:00Z",
    ]);
    expect(pogingenVanLaatsteWeek([])).toEqual([]);
  });

  it("waarschuwt als Vercel deze week na maandag 10:00 nog niet heeft aangeroepen", () => {
    const vorigeWeek = [poging("2026-11-09T07:10:00Z", "verstuurd", { week: "2026-W46", aantalTrainingen: 1 })];

    // Maandag 16 november, 09:30: nog geen waarschuwing.
    expect(pogingenOverzicht(vorigeWeek, new Date("2026-11-16T08:30:00Z")).waarschuwing).toBeNull();
    // Maandag 11:00: wel.
    const maandag = pogingenOverzicht(vorigeWeek, new Date("2026-11-16T10:00:00Z"));
    expect(maandag.waarschuwing).toContain("nog niet aangeroepen");
    expect(maandag.kop).toBe("Automatische pogingen in week 46");
    // Woensdag: de mail is niet gegaan.
    expect(pogingenOverzicht(vorigeWeek, new Date("2026-11-18T10:00:00Z")).waarschuwing).toContain(
      "niet aangeroepen",
    );
  });

  it("geen waarschuwing als er deze week een aanroep was", () => {
    const overzicht = pogingenOverzicht(
      [poging("2026-11-16T07:10:00Z", "verstuurd", { aantalTrainingen: 2 })],
      new Date("2026-11-16T12:00:00Z"),
    );
    expect(overzicht.waarschuwing).toBeNull();
    expect(overzicht.kop).toBe("Automatische pogingen deze week");
    expect(overzicht.regels).toEqual([
      { tijdstip: "maandag 16-11-2026 om 08:10", tekst: "Verstuurd, met 2 trainingen.", goed: true },
    ]);
  });
});

describe("de vaste aanroepen in vercel.json (SPEC.md 6.6)", () => {
  const instellingen = JSON.parse(
    readFileSync(join(process.cwd(), "vercel.json"), "utf8"),
  ) as { crons: { path: string; schedule: string }[] };
  const weekmail = instellingen.crons.filter((cron) => cron.path === "/api/weekmail");

  /** De UTC-uren waarop Vercel het portaal op deze weekdag aanroept (1 is maandag). */
  function urenOp(weekdag: number): number[] {
    return weekmail
      .map((cron) => cron.schedule.split(" "))
      .filter(([minuut, , dag, maand, dagen]) => {
        expect(minuut).toBe("0");
        expect(dag).toBe("*");
        expect(maand).toBe("*");
        return dagen.split(",").includes(String(weekdag));
      })
      .map(([, uur]) => Number(uur));
  }

  it("de eerste aanroep valt op maandag om 08:xx Nederlandse tijd, in zomer- en wintertijd", () => {
    // 26 oktober 2026 (winter) en 1 juni 2026 (zomer) zijn maandagen.
    for (const datum of ["2026-10-26", "2026-06-01"]) {
      const uren = urenOp(1);
      const binnen = uren.filter((uur) =>
        binnenWeekmailVenster(new Date(`${datum}T${String(uur).padStart(2, "0")}:00:00Z`)),
      );
      expect(binnen.length).toBeGreaterThan(0);
      const eerste = `${datum}T${String(Math.min(...binnen)).padStart(2, "0")}:00:00Z`;
      expect(tijdstipInNederland(eerste)).toContain("om 08:00");
    }
  });

  it("probeert het op maandag en dinsdag meerdere keren", () => {
    expect(urenOp(1).length).toBeGreaterThanOrEqual(4);
    expect(urenOp(2).length).toBeGreaterThanOrEqual(4);
    expect(urenOp(3)).toEqual([]);
  });
});
