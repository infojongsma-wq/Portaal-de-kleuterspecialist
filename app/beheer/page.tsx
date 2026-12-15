import Link from "next/link";
import { CalendarDays, ChevronDown, Lock } from "lucide-react";

import { Pagina } from "@/components/pagina";
import { KilometervergoedingInstelling } from "@/components/beheer/kilometervergoeding-instelling";
import { MedewerkersBeheer } from "@/components/beheer/medewerkers-beheer";
import { RittenOverzicht } from "@/components/beheer/ritten-overzicht";
import { SoortenBeheer } from "@/components/beheer/soorten-beheer";
import { TrainingenGedaan } from "@/components/beheer/trainingen-gedaan";
import { VerblijfskostenBeheer } from "@/components/beheer/verblijfskosten-beheer";
import { WeekmailBlok } from "@/components/beheer/weekmail-blok";
import { Voortgangsbalk } from "@/components/uren/voortgangsbalk";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import {
  haalAlleActiviteitsoorten,
  haalContract,
  haalContractVanJaar,
  haalContracten,
  haalGedaneTrainingen,
  haalInstellingen,
  haalNietInzetbareDagen,
  haalProfielen,
  huidigeMedewerker,
  isBeheerder,
  jaarnormBalans,
  urenPerCategorie,
} from "@/lib/data/queries";
import {
  formatteerBedrag,
  formatteerDatum,
  formatteerUren,
  naarIsoDatum,
} from "@/lib/formatteer";
import { rittenset } from "@/lib/data/ritten";
import { trainingsboekhouding } from "@/lib/data/trainingen";
import { verblijfskostenset } from "@/lib/data/verblijfskosten";
import { weekmailPogingen } from "@/lib/data/weekmail";
import {
  verblijfskostenPerMedewerker,
  verblijfskostenTotaal,
} from "@/lib/ritten/verblijfskosten";
import {
  isMaand,
  LAATSTE_DAG_VAN_DE_RITMAAND,
  maandVan,
  RITMAAND_IN_WOORDEN,
  vandaagInNederland,
  verschuifMaand,
} from "@/lib/ritten/maand";
import { rittenmaand } from "@/lib/ritten/overzicht";
import { aantalTrainingen, voorDeWeekmail } from "@/lib/trainingen/gedaan";
import { CATEGORIELABELS } from "@/lib/uren";
import { pogingenOverzicht } from "@/lib/weekmail/pogingen";
import { mailInstellingen } from "@/lib/weekmail/smtp";
import { tijdstipInNederland } from "@/lib/weekmail/tijd";

export const metadata = { title: "Beheer · De Kleuterspecialist" };
export const dynamic = "force-dynamic";

/** Beheerdersportaal (SPEC.md 6.6). */
export default async function BeheerPagina({
  searchParams,
}: {
  searchParams: Promise<{ ritmaand?: string }>;
}) {
  const parameters = await searchParams;
  const nu = new Date();
  const vandaag = naarIsoDatum(nu);
  const jaar = nu.getFullYear();
  const jaarStart = `${jaar}-01-01`;
  const jaarEind = `${jaar}-12-31`;

  const beheerder = await isBeheerder();

  if (!beheerder) {
    return (
      <Pagina titel="Beheer">
        <Card className="p-6 text-sm text-muted-foreground">
          Dit scherm is alleen voor de beheerder.
        </Card>
      </Pagina>
    );
  }

  const [
    ik,
    instellingen,
    profielen,
    nietInzetbareDagen,
    soorten,
    ritten,
    boekhouding,
    verblijf,
    pogingen,
  ] = await Promise.all([
    huidigeMedewerker(),
    haalInstellingen(),
    haalProfielen(),
    haalNietInzetbareDagen(),
    haalAlleActiviteitsoorten(),
    rittenset(),
    trainingsboekhouding(),
    verblijfskostenset(),
    // De lijst met pogingen is een hulpmiddel: lukt het lezen niet, dan
    // staat de rest van Beheer er gewoon.
    weekmailPogingen().catch(() => ({ beschikbaar: false, pogingen: [] })),
  ]);
  const trainingenGedaan = await haalGedaneTrainingen(boekhouding);
  // Alleen het adres en welke instellingen ontbreken; het wachtwoord komt
  // nooit in de pagina.
  const mail = mailInstellingen();
  const aantalVoorWeekmail = aantalTrainingen(voorDeWeekmail(trainingenGedaan));
  const verblijfskosten = verblijfskostenPerMedewerker(
    verblijf.declaraties,
    profielen.map((profiel) => ({
      id: profiel.id,
      naam: `${profiel.voornaam} ${profiel.achternaam}`.trim(),
      actief: profiel.actief,
      rol: profiel.rol,
    })),
  );
  const nogTeBetalen = verblijf.declaraties.filter((d) => d.betaaldOp === null);
  const aantalTeFactureren = trainingenGedaan.reduce(
    (som, medewerker) =>
      som +
      medewerker.trainingen.filter((training) => !training.factuurVerstuurdOp).length,
    0,
  );

  // De maand van het ritten-overzicht; standaard de huidige.
  const dezeRitmaand = maandVan(vandaagInNederland());
  const ritmaand = isMaand(parameters.ritmaand) ? parameters.ritmaand : dezeRitmaand;
  const rittenOverzicht = rittenmaand(
    ritten.ritten,
    ritmaand,
    profielen.map((profiel) => ({
      id: profiel.id,
      naam: `${profiel.voornaam} ${profiel.achternaam}`.trim(),
      actief: profiel.actief,
    })),
  );

  // Alles per medewerker vooraf ophalen; in de opmaak zelf valt niet te wachten.
  const medewerkers = await Promise.all(
    profielen
      .filter((profiel) => profiel.rol === "medewerker")
      .map(async (medewerker) => ({
        profiel: medewerker,
        balans: await jaarnormBalans(medewerker.id, jaar),
        contract: await haalContractVanJaar(medewerker.id, jaar),
        categorieen: await urenPerCategorie(
          medewerker.id,
          jaarStart,
          jaarEind,
          "gerealiseerd",
        ),
      })),
  );

  const contractenVanIedereen = await Promise.all(
    profielen.map(async (profiel) => ({
      profiel,
      contract: await haalContract(profiel.id, vandaag),
      contracten: await haalContracten(profiel.id),
    })),
  );

  // De fulltimenorm hoort uit de database te komen, niet uit de code. Is er nog
  // geen enkel contract, dan valt er ook geen jaarnorm te tonen.
  const normUitContracten =
    contractenVanIedereen.find((regel) => regel.contract)?.contract
      ?.normFulltime ?? null;

  const perJaar = new Map<number, number>();
  for (const dag of nietInzetbareDagen) {
    const dagJaar = Number(dag.datum.slice(0, 4));
    perJaar.set(dagJaar, (perJaar.get(dagJaar) ?? 0) + 1);
  }

  return (
    <Pagina
      titel="Beheer"
      omschrijving="Medewerkers, urenverantwoording en stamgegevens."
      acties={
        <Button asChild>
          <Link href="/beheer/agenda">
            <CalendarDays aria-hidden />
            Agenda medewerkers
          </Link>
        </Button>
      }
    >
      <div className="grid grid-cols-1 gap-5">
        {/* Trainingen gedaan: in- en uit te klappen, standaard dicht */}
        <Card id="trainingen" className="scroll-mt-20 p-0">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
              <div className="grid gap-1">
                <CardTitle>Trainingen gedaan</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {boekhouding.beschikbaar
                    ? `${aantalTeFactureren} nog te factureren · ${aantalVoorWeekmail} nieuw voor de weekmail`
                    : "Nog één stap nodig; klik om te openen."}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                <span className="group-open:hidden">Openen</span>
                <span className="hidden group-open:inline">Sluiten</span>
                <ChevronDown
                  aria-hidden
                  className="size-5 transition-transform group-open:rotate-180"
                />
              </span>
            </summary>

            <p className="px-6 pb-4 text-sm text-muted-foreground">
              Per medewerker de trainingen en observaties op school die als
              gedaan zijn afgevinkt, de nieuwste bovenaan. Vink Ja aan wanneer
              je de school de factuur hebt gestuurd; de training gaat dan naar
              het tabblad Factuur verstuurd en komt niet meer in de weekmail.
              Alleen jij ziet dit vinkje. Het label Nieuw betekent: komt in de
              volgende weekmail.
            </p>
            {boekhouding.beschikbaar ? (
              <>
                <WeekmailBlok
                  ontvanger={mail.instellingen?.aan ?? null}
                  ontbreekt={mail.ontbreekt}
                  laatste={
                    boekhouding.laatsteWeekmail
                      ? {
                          tijdstip: tijdstipInNederland(
                            boekhouding.laatsteWeekmail.verzondenOp,
                          ),
                          aantal: boekhouding.laatsteWeekmail.aantalTrainingen,
                        }
                      : null
                  }
                  aantalNieuw={aantalVoorWeekmail}
                  pogingen={
                    pogingen.beschikbaar
                      ? pogingenOverzicht(pogingen.pogingen, nu)
                      : null
                  }
                />
                <TrainingenGedaan lijst={trainingenGedaan} />
              </>
            ) : (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                Nog één stap: het vinkje Factuur verstuurd staat nog niet in de
                database. Zie PUBLICEREN.md, stap 4e.
              </p>
            )}
          </details>
        </Card>

        {/* Verblijfskosten: in- en uit te klappen, standaard dicht */}
        <Card id="verblijfskosten" className="scroll-mt-20 p-0">
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-xl p-5 hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
              <div className="grid gap-1">
                <CardTitle>Verblijfskosten</CardTitle>
                <p className="text-sm text-muted-foreground">
                  {verblijf.beschikbaar
                    ? nogTeBetalen.length === 0
                      ? "Niets te betalen"
                      : `${formatteerBedrag(verblijfskostenTotaal(nogTeBetalen))} nog te betalen · ${nogTeBetalen.length} ${nogTeBetalen.length === 1 ? "declaratie" : "declaraties"}`
                    : "Nog één stap nodig; klik om te openen."}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground">
                <span className="group-open:hidden">Openen</span>
                <span className="hidden group-open:inline">Sluiten</span>
                <ChevronDown
                  aria-hidden
                  className="size-5 transition-transform group-open:rotate-180"
                />
              </span>
            </summary>

            <p className="px-6 pb-4 text-sm text-muted-foreground">
              Wat de medewerkers bij Ritten declareren, zoals een hotel. Vink Ja
              aan wanneer jullie het bedrag hebben betaald; de declaratie gaat
              dan naar het tabblad Betaald, en de medewerker kan hem niet meer
              wijzigen. De kopie van de bon komt per mail.
            </p>
            {verblijf.beschikbaar ? (
              <VerblijfskostenBeheer lijst={verblijfskosten} />
            ) : (
              <p className="px-6 pb-6 text-sm text-muted-foreground">
                Nog één stap: de verblijfskosten staan nog niet in de database.
                Zie PUBLICEREN.md, stap 4g.
              </p>
            )}
          </details>
        </Card>

        {/* Urenverantwoording per medewerker */}
        {medewerkers.map(({ profiel, balans, contract, categorieen }) => {
          const totaalCategorieen = categorieen.reduce(
            (som, regel) => som + regel.uren,
            0,
          );

          return (
            <Card key={profiel.id}>
              <CardHeader>
                <CardTitle>
                  Urenverantwoording {jaar} — {profiel.voornaam}{" "}
                  {profiel.achternaam}
                </CardTitle>
                <p className="text-sm text-muted-foreground">
                  {contract
                    ? `${formatteerUren(contract.urenPerWeek)} uur per week vanaf ${formatteerDatum(contract.ingangsdatum)} · fulltimenorm ${formatteerUren(contract.normFulltime)} uur`
                    : "Nog geen contract vastgelegd."}
                </p>
              </CardHeader>

              <CardContent className="grid gap-6">
                {balans ? (
                  <>
                    <Voortgangsbalk
                      gerealiseerd={balans.gerealiseerdeUren}
                      norm={balans.normPeriode}
                    />

                    <div className="grid gap-6 lg:grid-cols-2">
                      <div>
                        <h3 className="mb-2 text-sm font-semibold">
                          Gepland versus gerealiseerd
                        </h3>
                        <Table>
                          <TableBody>
                            <TableRow>
                              <TableCell>Gepland</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatteerUren(balans.geplandeUren)}
                              </TableCell>
                            </TableRow>
                            <TableRow>
                              <TableCell>Gerealiseerd</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatteerUren(balans.gerealiseerdeUren)}
                              </TableCell>
                            </TableRow>
                            <TableRow>
                              <TableCell>Jaarnorm</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatteerUren(balans.normPeriode)}
                              </TableCell>
                            </TableRow>
                            <TableRow>
                              <TableCell className="font-medium">
                                {balans.nogTeGaan >= 0
                                  ? "Nog te gaan"
                                  : "Boven de norm"}
                              </TableCell>
                              <TableCell
                                className={`text-right font-medium tabular-nums ${
                                  balans.nogTeGaan >= 0
                                    ? "text-merk-turquoise"
                                    : "text-amber-600"
                                }`}
                              >
                                {formatteerUren(Math.abs(balans.nogTeGaan))}
                              </TableCell>
                            </TableRow>
                          </TableBody>
                        </Table>
                      </div>

                      <div>
                        <h3 className="mb-2 text-sm font-semibold">
                          Uitsplitsing per categorie (gerealiseerd)
                        </h3>
                        {categorieen.length === 0 ? (
                          <p className="text-sm text-muted-foreground">
                            Nog geen gerealiseerde uren dit jaar.
                          </p>
                        ) : (
                          <ul className="grid gap-1.5">
                            {categorieen.map((regel) => (
                              <li key={regel.categorie} className="text-sm">
                                <div className="flex justify-between gap-4">
                                  <span>{CATEGORIELABELS[regel.categorie]}</span>
                                  <span className="tabular-nums">
                                    {formatteerUren(regel.uren)}
                                  </span>
                                </div>
                                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                                  <div
                                    className="h-full rounded-full bg-merk-turquoise"
                                    style={{
                                      width: `${(regel.uren / totaalCategorieen) * 100}%`,
                                    }}
                                  />
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>

                    {balans.dagenPeriode < balans.dagenJaar ? (
                      <p className="text-xs text-muted-foreground">
                        Naar rato: in dienst van{" "}
                        {formatteerDatum(balans.periodeStart)} tot en met{" "}
                        {formatteerDatum(balans.periodeEind)} — dat is{" "}
                        {balans.dagenPeriode} van de {balans.dagenJaar} dagen,
                        dus {formatteerUren(balans.normPeriode)} van de{" "}
                        {formatteerUren(balans.persoonlijkeJaarnorm)} uur.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Zonder contract is er geen norm te berekenen. Leg de uren
                    per week vast bij Medewerkers, met het potloodje achter de
                    regel.
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}

        {/* Ritten */}
        <Card id="ritten" className="scroll-mt-20 p-0">
          <CardHeader>
            <CardTitle>Ritten</CardTitle>
            <p className="text-sm text-muted-foreground">
              Per maand per medewerker: het aantal ritten, de kilometers en de
              kilometervergoeding. Een ritmaand loopt {RITMAAND_IN_WOORDEN},
              zodat je na de {LAATSTE_DAG_VAN_DE_RITMAAND}e kunt uitbetalen.
              Met Bekijken zie je de ritten zelf en kun je ze afdrukken.
            </p>
          </CardHeader>
          {ritten.beschikbaar ? (
            <RittenOverzicht
              overzicht={rittenOverzicht}
              maand={ritmaand}
              vorigeMaand={verschuifMaand(ritmaand, -1)}
              volgendeMaand={verschuifMaand(ritmaand, 1)}
              dezeMaand={dezeRitmaand}
              ikId={ik.id}
            />
          ) : (
            <p className="px-6 pb-6 text-sm text-muted-foreground">
              De rittenregistratie staat nog niet in de database. Zie
              PUBLICEREN.md, stap 4d.
            </p>
          )}
        </Card>

        {/* Medewerkers */}
        <Card className="p-0">
          <CardHeader>
            <CardTitle>Medewerkers</CardTitle>
            <p className="text-sm text-muted-foreground">
              Naam, rol, dienstverband, standplaats en contract. De datums van
              in- en uitdiensttreding bepalen over welk deel van het jaar de
              norm wordt gerekend.
            </p>
          </CardHeader>
          <MedewerkersBeheer
            medewerkers={contractenVanIedereen}
            ikId={ik.id}
            vandaag={vandaag}
            normFulltime={normUitContracten}
          />
        </Card>

        <div className="grid gap-5 lg:grid-cols-2">
          {/* Soorten afspraken */}
          <Card className="p-0">
            <CardHeader>
              <CardTitle>Soorten afspraken</CardTitle>
              <p className="text-sm text-muted-foreground">
                Bij een training of observatie bepalen deze uren wat een
                afspraak oplevert; de medewerker vult ze niet in. Een wijziging
                geldt vooruit: bestaande afspraken houden de uren waarmee ze
                zijn vastgelegd. Bij soorten als Literatuurstudie vult de
                medewerker de uren zelf in.
              </p>
            </CardHeader>
            <SoortenBeheer soorten={soorten} />
          </Card>

          {/* Instellingen */}
          <Card>
            <CardHeader>
              <CardTitle>Instellingen</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-2.5 text-sm">
                <Instelling
                  label="Eigen reistijd per dag"
                  waarde={`${formatteerUren(instellingen.eigenReistijdUrenPerDag)} uur`}
                />
                <Instelling
                  label="Afronding automatische reistijd"
                  waarde={`${instellingen.reistijdAfrondingMinuten} minuten`}
                />
                <Instelling
                  label="Waarschuwing boven"
                  waarde={`${formatteerUren(instellingen.maxUrenPerDagWaarschuwing)} uur per dag`}
                />
                <KilometervergoedingInstelling
                  waarde={instellingen.kilometervergoedingPerKm}
                />
              </dl>
            </CardContent>
          </Card>
        </div>

        {/* Niet-inzetbare dagen */}
        <Card>
          <CardHeader>
            <CardTitle>Niet-inzetbare dagen</CardTitle>
            <p className="text-sm text-muted-foreground">
              Schoolvakanties en feestdagen van regio Noord. Ze veranderen niets
              aan het <strong>aantal</strong> uren dat je moet maken — de
              jaarnorm van 1659 uur bij een voltijds dienstverband heeft de
              vakantie-uren er al uit. Ze bepalen <strong>wanneer</strong> je
              die uren geacht wordt te maken: de normlijn staat stil tijdens een
              schoolvakantie en loopt tijdens schoolweken.
            </p>
          </CardHeader>
          <CardContent className="grid gap-3">
            {perJaar.size === 0 ? (
              <p className="text-sm text-muted-foreground">
                Er staan nog geen vakantiedagen in. De jaarnorm klopt wel, maar
                het portaal smeert hem uit over alle weekdagen. In een
                vakantieweek lijkt het daardoor alsof er achterstand ontstaat.
              </p>
            ) : (
              <ul className="grid gap-1.5 text-sm">
                {[...perJaar.entries()]
                  .sort(([a], [b]) => a - b)
                  .map(([dagJaar, aantal]) => (
                    <li key={dagJaar} className="flex justify-between gap-4">
                      <span>{dagJaar}</span>
                      <span className="tabular-nums">
                        {aantal} dagen vastgelegd
                      </span>
                    </li>
                  ))}
              </ul>
            )}
            <p className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
              Vul per schooljaar de officiële vakantiedata van regio Noord in.
              Eén uitzondering waarbij ze wél het aantal uren bepalen: begint of
              eindigt een dienstverband midden in het jaar, dan wordt de norm
              naar rato berekend over de inzetbare dagen.
            </p>
          </CardContent>
        </Card>

        {/* Nog te bouwen */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="size-4" aria-hidden />
              Nog niet in dit portaal
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-1.5 text-sm text-muted-foreground">
              <li>
                Niet-inzetbare dagen en instellingen wijzigen — nu alleen te
                lezen.
              </li>
              <li>
                Wijzigingslog — de databasetriggers vullen hem al, het scherm
                ontbreekt nog.
              </li>
              <li>Tweestapsverificatie voor de beheerder.</li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </Pagina>
  );
}

function Instelling({ label, waarde }: { label: string; waarde: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{waarde}</dd>
    </div>
  );
}
