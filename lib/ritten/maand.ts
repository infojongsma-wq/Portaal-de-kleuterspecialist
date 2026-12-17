import { addMonths, format, isValid, parse } from "date-fns";
import { nl } from "date-fns/locale";

/**
 * Maanden voor de rittenregistratie (SPEC.md 6.7). Een maand schrijven we als
 * `jjjj-mm`, bijvoorbeeld `2026-11`; zo staat hij ook in het adres van de
 * pagina.
 *
 * Een ritmaand is geen kalendermaand. De ritten en verblijfskosten worden elke
 * maand gedeclareerd en uitbetaald, tot en met de 15e. Een ritmaand loopt
 * daarom van de 16e van de vorige maand tot en met de 15e, en heet naar de
 * maand waarin hij eindigt: `2027-01` (januari 2027) is 16-12-2026 tot en
 * met 15-01-2027.
 *
 * Tot en met november 2026 eindigde een ritmaand op de 20e; november 2026
 * (21-10-2026 t/m 20-11-2026) is zo uitbetaald. De overgangsmaand december
 * 2026 loopt daarom van 21-11-2026 t/m 15-12-2026, zodat geen rit twee keer
 * wordt uitbetaald.
 *
 * Pure functies, behalve `vandaagInNederland`, die de klok leest.
 */

/**
 * De laatste dag van een ritmaand, nu. Op verzoek van de opdrachtgever (december
 * 2026), zodat er na het einde van de ritmaand wat meer tijd is om uit te
 * betalen.
 */
export const LAATSTE_DAG_VAN_DE_RITMAAND = 15;

/**
 * Welke laatste dag gold vanaf welke ritmaand, de oudste eerst. Uitbetaalde
 * maanden houden zo de periode waarmee ze zijn uitbetaald.
 */
const LAATSTE_DAG_VANAF: { vanaf: string; dag: number }[] = [
  // Tot en met november 2026: de 20e (op verzoek van de opdrachtgever,
  // november 2026). Daarvoor waren het kalendermaanden, maar die staan nu
  // ook op de 20e, zodat de maanden op elkaar aansluiten.
  { vanaf: "0000-01", dag: 20 },
  { vanaf: "2026-12", dag: LAATSTE_DAG_VAN_DE_RITMAAND },
];

/** De laatste dag van een bepaalde ritmaand: de 20e tot en met november 2026, daarna de 15e. */
export function laatsteDagVan(maand: string): number {
  let dag = LAATSTE_DAG_VANAF[0].dag;
  for (const regel of LAATSTE_DAG_VANAF) {
    if (maand >= regel.vanaf) dag = regel.dag;
  }
  return dag;
}

/** In gewone taal: "van de 16e van de vorige maand tot en met de 15e". */
export const RITMAAND_IN_WOORDEN = `van de ${LAATSTE_DAG_VAN_DE_RITMAAND + 1}e van de vorige maand tot en met de ${LAATSTE_DAG_VAN_DE_RITMAAND}e`;

const MAAND_PATROON = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isMaand(waarde: string | null | undefined): waarde is string {
  return typeof waarde === "string" && MAAND_PATROON.test(waarde);
}

/**
 * De datum van vandaag in Nederland, als `jjjj-mm-dd`.
 *
 * De server draait in UTC. Tussen middernacht en twee uur 's nachts is het
 * daar nog gisteren; zonder deze omrekening zou een rit van net na
 * middernacht op de verkeerde dag, of zelfs in de verkeerde maand, landen.
 */
export function vandaagInNederland(nu: Date = new Date()): string {
  const delen = new Intl.DateTimeFormat("nl-NL", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(nu);
  const deel = (soort: string) =>
    delen.find((onderdeel) => onderdeel.type === soort)?.value ?? "";
  return `${deel("year")}-${deel("month")}-${deel("day")}`;
}

/**
 * De ritmaand waar een datum in valt: `2027-01-15` hoort bij `2027-01`, en
 * `2027-01-16` al bij `2027-02`.
 */
export function maandVan(datum: string): string {
  const kalendermaand = datum.slice(0, 7);
  const dag = Number(datum.slice(8, 10));
  return dag > laatsteDagVan(kalendermaand)
    ? verschuifMaand(kalendermaand, 1)
    : kalendermaand;
}

function eersteDag(maand: string): Date {
  return parse(`${maand}-01`, "yyyy-MM-dd", new Date());
}

/** Een maand verder of terug: `verschuifMaand("2026-12", 1)` is `2027-01`. */
export function verschuifMaand(maand: string, stappen: number): string {
  return format(addMonths(eersteDag(maand), stappen), "yyyy-MM");
}

/** `2026-11` wordt `november 2026`. */
export function maandNaam(maand: string): string {
  const datum = eersteDag(maand);
  return isValid(datum) ? format(datum, "MMMM yyyy", { locale: nl }) : maand;
}

/**
 * De eerste en de laatste dag van een ritmaand, als `jjjj-mm-dd`: bij
 * `2027-01` zijn dat `2026-12-16` en `2027-01-15`. Hij begint de dag na het
 * einde van de vorige ritmaand.
 */
export function periodeVan(maand: string): { van: string; tot: string } {
  const dag = (getal: number) => String(getal).padStart(2, "0");
  const vorige = verschuifMaand(maand, -1);
  return {
    van: `${vorige}-${dag(laatsteDagVan(vorige) + 1)}`,
    tot: `${maand}-${dag(laatsteDagVan(maand))}`,
  };
}

/** `2027-01` wordt `16-12-2026 t/m 15-01-2027`. */
export function periodeTekst(maand: string): string {
  const { van, tot } = periodeVan(maand);
  const opgemaakt = (iso: string) =>
    format(parse(iso, "yyyy-MM-dd", new Date()), "dd-MM-yyyy");
  return `${opgemaakt(van)} t/m ${opgemaakt(tot)}`;
}

/** Valt een datum in een ritmaand? */
export function inMaand(datum: string, maand: string): boolean {
  return maandVan(datum) === maand;
}
