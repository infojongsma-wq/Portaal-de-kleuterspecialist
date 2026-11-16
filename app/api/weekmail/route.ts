import { cronGeheimKlopt } from "@/lib/cron/geheim";
import { supabaseBeheer } from "@/lib/supabase/beheer";
import { legPogingVast, pogingVanUitkomst } from "@/lib/weekmail/pogingen";
import { binnenWeekmailVenster, weekInNederland } from "@/lib/weekmail/tijd";
import { verstuurWeekmail } from "@/lib/weekmail/versturen";

/**
 * De vaste weekmail (SPEC.md 6.6), vanaf maandag 08:00 Nederlandse tijd.
 *
 * Vercel roept dit adres op maandag en dinsdag een paar keer aan (zie
 * `crons` in `vercel.json`). De eerste aanroep vanaf maandag 08:00 verstuurt
 * de mail. Mislukt dat, dan probeert de volgende aanroep het opnieuw, tot en
 * met dinsdag; is de mail weg, dan doen de volgende aanroepen niets. Zie
 * `lib/weekmail/tijd.ts`.
 *
 * Elke aanroep komt met zijn uitkomst in de tabel `weekmail_pogingen`, zodat
 * de beheerder in Beheer ziet wat er gebeurde.
 *
 * Er draait geen ingelogde gebruiker, dus de gegevens komen met de geheime
 * sleutel. Daarom is `CRON_SECRET` hier verplicht: Vercel stuurt die mee, en
 * ieder ander verzoek wordt geweigerd. Het antwoord bevat geen namen of
 * adressen, alleen of het gelukt is.
 */

export const dynamic = "force-dynamic";

export async function GET(verzoek: Request) {
  const geheim = process.env.CRON_SECRET?.trim();

  if (!geheim) {
    console.warn("[weekmail] CRON_SECRET ontbreekt");
    return Response.json(
      { verstuurd: false, reden: "CRON_SECRET staat niet bij de omgevingsvariabelen." },
      { status: 503 },
    );
  }
  if (!cronGeheimKlopt(verzoek.headers.get("authorization"), geheim)) {
    console.warn("[weekmail] aanroep geweigerd: het geheim klopt niet");
    return Response.json({ verstuurd: false }, { status: 401 });
  }

  const supabase = supabaseBeheer();
  if (!supabase) {
    console.warn("[weekmail] SUPABASE_SERVICE_ROLE_KEY ontbreekt");
    return Response.json(
      { verstuurd: false, reden: "SUPABASE_SERVICE_ROLE_KEY staat niet bij de omgevingsvariabelen." },
      { status: 503 },
    );
  }

  const nu = new Date();
  const week = weekInNederland(nu);

  if (!binnenWeekmailVenster(nu)) {
    await legPogingVast(supabase, {
      nu,
      week,
      uitkomst: "buiten-venster",
      melding: null,
      aantalTrainingen: null,
    });
    console.info(`[weekmail] ${week}: nog niet`);
    return Response.json({
      verstuurd: false,
      reden: "Nu niet: de weekmail gaat vanaf maandag 08:00 Nederlandse tijd, tot en met dinsdag.",
    });
  }

  const uitkomst = await verstuurWeekmail(supabase, { automatisch: true, nu });
  await legPogingVast(supabase, { nu, week, ...pogingVanUitkomst(uitkomst) });
  console.info(`[weekmail] ${week}: ${uitkomst.status}`);

  switch (uitkomst.status) {
    case "verstuurd":
      return Response.json({ verstuurd: true, aantal: uitkomst.aantal });
    case "al-verstuurd":
      return Response.json({ verstuurd: false, reden: "Deze week is de weekmail al verstuurd." });
    case "niet-ingesteld":
      return Response.json(
        { verstuurd: false, reden: `Nog in te stellen: ${uitkomst.ontbreekt.join(", ")}.` },
        { status: 503 },
      );
    case "fout":
      return Response.json({ verstuurd: false, reden: uitkomst.melding }, { status: 502 });
  }
}
