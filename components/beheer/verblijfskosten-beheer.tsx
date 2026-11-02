"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

import { zetVerblijfskostenBetaald } from "@/app/beheer/acties";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { Verblijfskosten } from "@/lib/data/types";
import { formatteerBedrag, formatteerDatum } from "@/lib/formatteer";
import { vandaagInNederland } from "@/lib/ritten/maand";
import {
  verblijfskostenTotaal,
  type VerblijfskostenVanMedewerker,
} from "@/lib/ritten/verblijfskosten";

type Tabblad = "te-betalen" | "betaald";

function hoortInTabblad(declaratie: Verblijfskosten, tabblad: Tabblad): boolean {
  return tabblad === "betaald"
    ? declaratie.betaaldOp !== null
    : declaratie.betaaldOp === null;
}

/**
 * Verblijfskosten in Beheer (SPEC.md 6.6): per medewerker de declaraties, in
 * de tabbladen "Nog te betalen" en "Betaald". Met het vinkje legt de
 * beheerder vast dat het bedrag is betaald.
 */
export function VerblijfskostenBeheer({
  lijst,
}: {
  lijst: VerblijfskostenVanMedewerker[];
}) {
  const [tabblad, setTabblad] = React.useState<Tabblad>("te-betalen");

  if (lijst.length === 0) {
    return (
      <p className="px-6 pb-6 text-sm text-muted-foreground">
        Er zijn nog geen medewerkers.
      </p>
    );
  }

  const aantal = (soort: Tabblad) =>
    lijst.reduce(
      (som, medewerker) =>
        som + medewerker.declaraties.filter((d) => hoortInTabblad(d, soort)).length,
      0,
    );

  const zichtbareMedewerkers =
    tabblad === "betaald"
      ? lijst.filter((medewerker) =>
          medewerker.declaraties.some((d) => hoortInTabblad(d, "betaald")),
        )
      : lijst;

  return (
    <div className="min-w-0">
      <div
        role="tablist"
        aria-label="Verblijfskosten"
        className="flex flex-wrap items-center gap-2 border-b px-6 pb-4"
      >
        {(
          [
            ["te-betalen", "Nog te betalen"],
            ["betaald", "Betaald"],
          ] as const
        ).map(([soort, label]) => (
          <Button
            key={soort}
            type="button"
            size="sm"
            role="tab"
            aria-selected={tabblad === soort}
            variant={tabblad === soort ? "default" : "outline"}
            onClick={() => setTabblad(soort)}
          >
            {label} ({aantal(soort)})
          </Button>
        ))}
      </div>

      {zichtbareMedewerkers.length === 0 ? (
        <p className="px-6 py-4 text-sm text-muted-foreground">
          Nog geen betaalde verblijfskosten.
        </p>
      ) : (
        zichtbareMedewerkers.map((medewerker) => (
          <MedewerkerBlok key={medewerker.id} medewerker={medewerker} tabblad={tabblad} />
        ))
      )}
    </div>
  );
}

function MedewerkerBlok({
  medewerker,
  tabblad,
}: {
  medewerker: VerblijfskostenVanMedewerker;
  tabblad: Tabblad;
}) {
  const zichtbaar = medewerker.declaraties.filter((d) => hoortInTabblad(d, tabblad));
  const totaal = verblijfskostenTotaal(zichtbaar);

  return (
    <section className="border-b last:border-b-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-6 pt-4 pb-2">
        <h3 className="font-semibold">{medewerker.naam}</h3>
        <p className="text-sm text-muted-foreground">
          {zichtbaar.length === 0
            ? tabblad === "te-betalen"
              ? "Niets te betalen"
              : "Nog niets betaald"
            : `${formatteerBedrag(totaal)} ${tabblad === "te-betalen" ? "te betalen" : "betaald"}`}
        </p>
      </div>

      {zichtbaar.length === 0 ? (
        <p className="px-6 pb-4 text-sm text-muted-foreground">
          {medewerker.declaraties.length === 0
            ? "Zodra er verblijfskosten zijn gedeclareerd, staan ze hier."
            : "Alles is betaald."}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-6">Datum</TableHead>
              <TableHead>Omschrijving</TableHead>
              <TableHead>Doel</TableHead>
              <TableHead className="text-right">Bedrag</TableHead>
              <TableHead className="pr-6">Betaald</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {zichtbaar.map((declaratie) => (
              <Regel key={declaratie.id} declaratie={declaratie} />
            ))}
          </TableBody>
          {zichtbaar.length > 1 ? (
            <TableFooter>
              <TableRow className="font-semibold">
                <TableCell className="pl-6" colSpan={3}>
                  Totaal
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatteerBedrag(totaal)}
                </TableCell>
                <TableCell className="pr-6" />
              </TableRow>
            </TableFooter>
          ) : null}
        </Table>
      )}
    </section>
  );
}

function Regel({ declaratie }: { declaratie: Verblijfskosten }) {
  const router = useRouter();
  // Begint bij wat de database zegt; na opslaan staat hier de datum van vandaag.
  const [betaaldOp, setBetaaldOp] = React.useState(declaratie.betaaldOp);
  const [bezig, setBezig] = React.useState(false);
  const [melding, setMelding] = React.useState<string | null>(null);
  const vinkId = `betaald-${declaratie.id}`;

  async function wissel(aan: boolean) {
    const vorige = betaaldOp;
    setBetaaldOp(aan ? vandaagInNederland() : null);
    setBezig(true);
    setMelding(null);
    try {
      const resultaat = await zetVerblijfskostenBetaald({ id: declaratie.id, betaald: aan });
      if (!resultaat.gelukt) {
        setBetaaldOp(vorige);
        setMelding(resultaat.melding ?? "Dat ging mis.");
        return;
      }
      router.refresh();
    } catch {
      setBetaaldOp(vorige);
      setMelding("Het portaal is niet bereikbaar. Probeer het zo nog eens.");
    } finally {
      setBezig(false);
    }
  }

  return (
    <TableRow>
      <TableCell className="whitespace-nowrap pl-6 align-top tabular-nums">
        {formatteerDatum(declaratie.datum)}
      </TableCell>
      <TableCell className="align-top">{declaratie.omschrijving}</TableCell>
      <TableCell className="align-top">{declaratie.doel}</TableCell>
      <TableCell className="whitespace-nowrap text-right align-top tabular-nums">
        {formatteerBedrag(declaratie.bedrag)}
      </TableCell>
      <TableCell className="pr-6 align-top">
        <div className="flex items-center gap-2">
          <Checkbox
            id={vinkId}
            checked={betaaldOp !== null}
            disabled={bezig}
            onCheckedChange={(waarde) => wissel(waarde === true)}
            aria-label={`Betaald: ${declaratie.omschrijving} van ${formatteerDatum(declaratie.datum)}`}
          />
          {/* Altijd "Ja" naast het vakje: aanvinken betekent "ja, betaald". */}
          <label htmlFor={vinkId} className="whitespace-nowrap text-sm">
            Ja
            {betaaldOp !== null ? (
              <span className="text-muted-foreground">, {formatteerDatum(betaaldOp)}</span>
            ) : null}
          </label>
        </div>
        {melding ? (
          <p role="alert" className="mt-1 text-xs text-destructive">
            {melding}
          </p>
        ) : null}
      </TableCell>
    </TableRow>
  );
}
