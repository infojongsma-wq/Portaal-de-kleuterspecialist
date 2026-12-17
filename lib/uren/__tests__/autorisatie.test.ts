import { describe, it } from "vitest";

/**
 * Testeis 7 uit SPEC.md hoofdstuk 9: medewerker A mag op geen enkele manier bij
 * de afspraken, uren of ritten van medewerker B.
 *
 * Deze test hoort niet in `lib/uren/` thuis — hij toetst de Row Level Security
 * in Postgres, niet de rekenregels. Hij kan pas draaien tegen een echte
 * Supabase-omgeving met twee testgebruikers.
 *
 * De policies staan in `supabase/migrations/`. Zolang deze tests openstaan is
 * fase 1 uit SPEC.md hoofdstuk 8 niet afgerond.
 */
describe("autorisatie: medewerker A versus medewerker B (SPEC.md 9.7)", () => {
  it.todo("medewerker A leest geen afspraken van medewerker B");
  it.todo("medewerker A wijzigt geen afspraken van medewerker B");
  it.todo("medewerker A leest geen urenregels van medewerker B");
  it.todo("medewerker A boekt geen urenregel op naam van medewerker B");
  it.todo("medewerker A leest het contract van medewerker B niet");
  it.todo("medewerker A leest geen ritten van medewerker B");
  it.todo("medewerker A wijzigt of verwijdert geen ritten van medewerker B");
  it.todo("een medewerker ziet of zet het vinkje Factuur verstuurd niet, ook niet bij een eigen training");
  it.todo("medewerker A ziet geen verblijfskosten van medewerker B");
  it.todo("een medewerker zet de eigen verblijfskosten niet op betaald, en wijzigt ze niet meer zodra ze betaald zijn");
  it.todo("medewerker A zet geen rit op naam van medewerker B");
  it.todo("medewerker A heeft geen toegang tot het wijzigingslog");
  it.todo("de beheerder leest de afspraken, uren en ritten van beide medewerkers");
});
