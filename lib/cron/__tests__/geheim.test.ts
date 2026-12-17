import { describe, expect, it } from "vitest";

import { cronGeheimBezwaren, cronGeheimKlopt } from "../geheim";

/** Verzonnen geheimen; het echte staat alleen in Vercel. */
const GEHEIM = "ProefGeheim1234567890";

describe("het geheim uit CRON_SECRET (SPEC.md 7)", () => {
  it("laat Vercel door met het juiste geheim", () => {
    expect(cronGeheimKlopt(`Bearer ${GEHEIM}`, GEHEIM)).toBe(true);
  });

  it("weigert een verkeerd of ontbrekend geheim", () => {
    expect(cronGeheimKlopt(`Bearer ${GEHEIM}x`, GEHEIM)).toBe(false);
    expect(cronGeheimKlopt(GEHEIM, GEHEIM)).toBe(false);
    expect(cronGeheimKlopt("Bearer ", GEHEIM)).toBe(false);
    expect(cronGeheimKlopt(null, GEHEIM)).toBe(false);
  });

  it("weigert alles als er geen geheim is ingesteld", () => {
    expect(cronGeheimKlopt("Bearer ", "")).toBe(false);
    expect(cronGeheimKlopt("Bearer  ", "  ")).toBe(false);
  });

  it("een spatie voor of achter het geheim maakt niet uit", () => {
    // Zo stuurt Vercel het mee als de waarde met een spatie is geplakt.
    expect(cronGeheimKlopt(`Bearer  ${GEHEIM}`, ` ${GEHEIM}`)).toBe(true);
    expect(cronGeheimKlopt(`Bearer ${GEHEIM}`, `${GEHEIM}\n`)).toBe(true);
    expect(cronGeheimKlopt(`bearer ${GEHEIM}`, GEHEIM)).toBe(true);
  });

  it("noemt wat er aan het geheim opvalt, zonder het geheim zelf", () => {
    expect(cronGeheimBezwaren(GEHEIM)).toEqual([]);
    expect(cronGeheimBezwaren(` ${GEHEIM}`)).toEqual([
      "begint of eindigt met een spatie of een lege regel",
    ]);
    expect(cronGeheimBezwaren("Proef Geheim 1234567890")).toEqual(["bevat een spatie"]);
    expect(cronGeheimBezwaren("ProefGeheïm1234567890")).toEqual([
      "bevat een teken dat geen gewone letter, cijfer of leesteken is",
    ]);
    expect(cronGeheimBezwaren("kort")).toEqual(["is korter dan 16 tekens"]);
    for (const bezwaar of cronGeheimBezwaren(" kort")) {
      expect(bezwaar).not.toContain("kort ");
    }
  });
});
