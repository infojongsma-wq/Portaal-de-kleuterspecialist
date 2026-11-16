import { cache } from "react";

import { supabaseServer } from "@/lib/supabase/server";
import { leesPogingen, type WeekmailPoging } from "@/lib/weekmail/pogingen";

/**
 * De automatische pogingen van de weekmail, voor Beheer (SPEC.md 6.6), met de
 * sessie van de ingelogde beheerder. `beschikbaar` is false zolang de SQL van
 * PUBLICEREN.md stap 4h nog niet is gedraaid; dan werkt de rest van Beheer
 * gewoon door.
 */
export const weekmailPogingen = cache(
  async (): Promise<{ beschikbaar: boolean; pogingen: WeekmailPoging[] }> =>
    leesPogingen(await supabaseServer()),
);
