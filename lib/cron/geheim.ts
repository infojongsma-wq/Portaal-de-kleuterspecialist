/**
 * Het geheim uit `CRON_SECRET` (SPEC.md 7). Vercel stuurt het mee als
 * `Authorization: Bearer <geheim>` bij de vaste aanroepen uit `vercel.json`:
 * de wekker en de weekmail. Ieder ander verzoek wordt geweigerd.
 *
 * Pure functies, zodat ze los te testen zijn. Het geheim zelf komt nooit in
 * een melding of op het scherm.
 */

/**
 * Klopt het geheim in de kop `Authorization`? Spaties voor of achter het
 * geheim tellen niet mee: die sluipen er makkelijk in bij het plakken in
 * Vercel, en de kop van het verzoek laat ze anders vallen dan de variabele.
 */
export function cronGeheimKlopt(autorisatie: string | null, geheim: string): boolean {
  const verwacht = geheim.trim();
  if (!autorisatie || !verwacht) return false;

  const gevonden = /^Bearer\s+(.+)$/i.exec(autorisatie.trim());
  return gevonden !== null && gevonden[1].trim() === verwacht;
}

/** Korter dan dit is te raden. Vercel raadt minstens 16 tekens aan. */
const MINSTE_LENGTE = 16;

/**
 * Wat er mis kan zijn met de waarde van `CRON_SECRET`, in gewone taal, voor
 * het scherm Diagnose. Leeg als er niets opvalt.
 */
export function cronGeheimBezwaren(geheim: string): string[] {
  const bezwaren: string[] = [];
  const kern = geheim.trim();

  if (kern !== geheim) {
    bezwaren.push("begint of eindigt met een spatie of een lege regel");
  }
  if (/\s/.test(kern)) {
    bezwaren.push("bevat een spatie");
  }
  // Alleen gewone letters, cijfers en leestekens gaan zonder meer mee in de
  // kop van een verzoek; een letter met een accent of een slim aanhalingsteken
  // kan onderweg veranderen.
  if (/[^\x21-\x7e]/.test(kern.replace(/\s/g, ""))) {
    bezwaren.push("bevat een teken dat geen gewone letter, cijfer of leesteken is");
  }
  if (kern.length > 0 && kern.length < MINSTE_LENGTE) {
    bezwaren.push(`is korter dan ${MINSTE_LENGTE} tekens`);
  }
  return bezwaren;
}
