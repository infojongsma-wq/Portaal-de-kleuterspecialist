import type { Verblijfskosten } from "@/lib/data/types";
import { afrondBedrag } from "@/lib/uren";

/**
 * Verblijfskosten optellen en per medewerker ordenen (SPEC.md 6.6 en 6.7).
 * Pure functies zonder databasetoegang, zodat ze los te testen zijn.
 */

/** Het totaal van een reeks declaraties, op hele centen. */
export function verblijfskostenTotaal(
  declaraties: Pick<Verblijfskosten, "bedrag">[],
): number {
  return afrondBedrag(declaraties.reduce((som, d) => som + d.bedrag, 0));
}

export interface VerblijfskostenVanMedewerker {
  id: string;
  naam: string;
  /** Nieuwste eerst. */
  declaraties: Verblijfskosten[];
}

/**
 * Per medewerker, voor Beheer. Wie actief medewerker is staat er altijd in;
 * de beheerder en wie niet meer actief is alleen als er declaraties zijn.
 */
export function verblijfskostenPerMedewerker(
  declaraties: Verblijfskosten[],
  medewerkers: { id: string; naam: string; actief: boolean; rol: string }[],
): VerblijfskostenVanMedewerker[] {
  return medewerkers
    .map((medewerker) => ({
      id: medewerker.id,
      naam: medewerker.naam,
      actief: medewerker.actief,
      rol: medewerker.rol,
      declaraties: declaraties
        .filter((d) => d.medewerkerId === medewerker.id)
        .sort(
          (a, b) =>
            b.datum.localeCompare(a.datum) ||
            b.aangemaaktOp.localeCompare(a.aangemaaktOp),
        ),
    }))
    .filter(
      (regel) =>
        (regel.actief && regel.rol === "medewerker") || regel.declaraties.length > 0,
    )
    .sort((a, b) => a.naam.localeCompare(b.naam, "nl"))
    .map(({ id, naam, declaraties: lijst }) => ({ id, naam, declaraties: lijst }));
}
