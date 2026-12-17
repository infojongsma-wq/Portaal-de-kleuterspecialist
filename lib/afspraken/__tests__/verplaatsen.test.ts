import { describe, expect, it } from "vitest";

import { nieuweVoorbereidingDatum } from "../verplaatsen";

describe("afspraak verplaatsen: de voorbereiding schuift mee (SPEC.md 6.2)", () => {
  it("op dezelfde dag blijft op dezelfde dag", () => {
    expect(nieuweVoorbereidingDatum("2026-11-10", "2026-11-10", "2026-11-17")).toBe(
      "2026-11-17",
    );
  });

  it("de dag ervoor blijft de dag ervoor, ook over een maandgrens", () => {
    expect(nieuweVoorbereidingDatum("2026-11-10", "2026-11-09", "2026-12-01")).toBe(
      "2026-11-30",
    );
  });

  it("zonder datum krijgt de voorbereiding de nieuwe datum", () => {
    expect(nieuweVoorbereidingDatum(null, null, "2026-11-17")).toBe("2026-11-17");
  });
});
