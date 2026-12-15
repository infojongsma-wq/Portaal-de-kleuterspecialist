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
 * maand waarin hij eindigt: `2026-11` (november 2026) is 16-10-2026 tot en
 * met 15-11-2026.
 *
 * Pure functies, behalve `vandaagInNederland`, die de klok leest.
 */

/**
 * De laatste dag van een ritmaand. Op verzoek van de opdrachtgever: eerst de
 * 20e (november 2026), daarna de 15e (december 2026), zodat er na het einde
 * van de ritmaand wat meer tijd is om de declaratie uit te betalen.
 */
export const LAATSTE_DAG_VAN_DE_RITMAAND = 15;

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
 * De ritmaand waar een datum in valt: `2026-10-15` hoort bij `2026-10`, en
 * `2026-10-16` al bij `2026-11`.
 */
export function maandVan(datum: string): string {
  const kalendermaand = datum.slice(0, 7);
  const dag = Number(datum.slice(8, 10));
  return dag > LAATSTE_DAG_VAN_DE_RITMAAND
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
 * `2026-11` zijn dat `2026-10-16` en `2026-11-15`.
 */
export function periodeVan(maand: string): { van: string; tot: string } {
  const dag = (getal: number) => String(getal).padStart(2, "0");
  return {
    van: `${verschuifMaand(maand, -1)}-${dag(LAATSTE_DAG_VAN_DE_RITMAAND + 1)}`,
    tot: `${maand}-${dag(LAATSTE_DAG_VAN_DE_RITMAAND)}`,
  };
}

/** `2026-11` wordt `16-10-2026 t/m 15-11-2026`. */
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
