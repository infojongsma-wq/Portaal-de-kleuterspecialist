import { addDays, differenceInCalendarDays, format, parseISO } from "date-fns";

/**
 * Een afspraak verplaatsen (SPEC.md 6.2): de nieuwe datum van de
 * voorbereiding. Stond die op dezelfde dag als de afspraak, of was er nog
 * geen datum, dan gaat hij mee naar de nieuwe dag. Stond hij eerder,
 * bijvoorbeeld de dag ervoor, dan blijft dat zo: hij schuift evenveel dagen
 * mee.
 *
 * Een pure functie, zodat hij los te testen is.
 */
export function nieuweVoorbereidingDatum(
  oudeDatum: string | null,
  oudeVoorbereidingDatum: string | null,
  nieuweDatum: string,
): string {
  if (!oudeDatum || !oudeVoorbereidingDatum || oudeVoorbereidingDatum === oudeDatum) {
    return nieuweDatum;
  }
  const verschil = differenceInCalendarDays(
    parseISO(oudeVoorbereidingDatum),
    parseISO(oudeDatum),
  );
  return format(addDays(parseISO(nieuweDatum), verschil), "yyyy-MM-dd");
}
