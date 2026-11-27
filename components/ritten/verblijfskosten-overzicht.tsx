"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Trash2 } from "lucide-react";

import { verwijderVerblijfskosten } from "@/app/ritten/acties";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import {
  formatteerBedrag,
  formatteerDatum,
  formatteerDatumKort,
} from "@/lib/formatteer";
import { maandNaam, periodeTekst } from "@/lib/ritten/maand";
import { verblijfskostenTotaal } from "@/lib/ritten/verblijfskosten";
import { cn } from "@/lib/utils";

/**
 * De verblijfskosten van één maand, onder de ritten (SPEC.md 6.7). Zolang
 * een declaratie niet is betaald, kan de medewerker hem wijzigen of
 * verwijderen. Gaat mee bij afdrukken.
 */
export function VerblijfskostenOverzicht({
  declaraties,
  maand,
  magWijzigen,
  geselecteerdeId,
  onWijzig,
}: {
  declaraties: Verblijfskosten[];
  maand: string;
  magWijzigen: boolean;
  geselecteerdeId: string | null;
  onWijzig: (declaratie: Verblijfskosten) => void;
}) {
  const router = useRouter();
  const [teVerwijderen, setTeVerwijderen] = React.useState<Verblijfskosten | null>(null);
  const [melding, setMelding] = React.useState<string | null>(null);
  const naamVanMaand = maandNaam(maand);
  const periode = periodeTekst(maand);

  async function verwijder() {
    if (!teVerwijderen) return;
    const resultaat = await verwijderVerblijfskosten(teVerwijderen.id);
    setTeVerwijderen(null);
    setMelding(resultaat.melding ?? null);
    if (resultaat.gelukt) router.refresh();
  }

  return (
    <Card className="gap-0 p-0 print:mt-6 print:break-inside-avoid">
      <div className="border-b p-4">
        <h2 className="text-lg font-semibold">Verblijfskosten van {naamVanMaand}</h2>
        <p className="text-xs text-muted-foreground">{periode}</p>
      </div>

      {declaraties.length === 0 ? (
        <p className="p-6 text-sm text-muted-foreground">
          Geen verblijfskosten in {naamVanMaand} ({periode}).
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-28">Datum</TableHead>
              <TableHead>Omschrijving</TableHead>
              <TableHead>Doel</TableHead>
              <TableHead className="text-right">Bedrag</TableHead>
              <TableHead>Betaald</TableHead>
              {magWijzigen ? <TableHead className="afdruk-verbergen w-24" /> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {declaraties.map((declaratie) => (
              <TableRow
                key={declaratie.id}
                className={cn(
                  declaratie.id === geselecteerdeId && "bg-accent/60 print:bg-transparent",
                )}
              >
                <TableCell className="tabular-nums">
                  <span className="print:hidden">{formatteerDatumKort(declaratie.datum)}</span>
                  <span className="hidden print:inline">{formatteerDatum(declaratie.datum)}</span>
                </TableCell>
                <TableCell>{declaratie.omschrijving}</TableCell>
                <TableCell className="max-w-64 truncate print:max-w-none print:whitespace-normal">
                  {declaratie.doel}
                </TableCell>
                <TableCell className="whitespace-nowrap text-right tabular-nums">
                  {formatteerBedrag(declaratie.bedrag)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {declaratie.betaaldOp ? (
                    <Badge variant="secondary">
                      Betaald op {formatteerDatum(declaratie.betaaldOp)}
                    </Badge>
                  ) : (
                    <span className="text-sm text-muted-foreground">Nog niet</span>
                  )}
                </TableCell>
                {magWijzigen ? (
                  <TableCell className="afdruk-verbergen">
                    {declaratie.betaaldOp ? null : (
                      <span className="flex justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Declaratie van ${formatteerDatum(declaratie.datum)} wijzigen`}
                          onClick={() => {
                            setMelding(null);
                            onWijzig(declaratie);
                          }}
                        >
                          <Pencil aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Declaratie van ${formatteerDatum(declaratie.datum)} verwijderen`}
                          onClick={() => setTeVerwijderen(declaratie)}
                        >
                          <Trash2 className="text-destructive" aria-hidden />
                        </Button>
                      </span>
                    )}
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow className="font-semibold">
              <TableCell colSpan={3}>Totaal {naamVanMaand}</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">
                {formatteerBedrag(verblijfskostenTotaal(declaraties))}
              </TableCell>
              <TableCell colSpan={magWijzigen ? 2 : 1} />
            </TableRow>
          </TableFooter>
        </Table>
      )}

      {melding ? (
        <p className="afdruk-verbergen px-4 py-3 text-sm text-muted-foreground" role="status">
          {melding}
        </p>
      ) : null}

      <Dialog
        open={teVerwijderen !== null}
        onOpenChange={(open) => {
          if (!open) setTeVerwijderen(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Declaratie verwijderen?</DialogTitle>
            <DialogDescription>
              {teVerwijderen
                ? `${formatteerDatum(teVerwijderen.datum)}: ${teVerwijderen.omschrijving}, ${formatteerBedrag(teVerwijderen.bedrag)}. Dit kun je niet ongedaan maken.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setTeVerwijderen(null)}>
              Nee, laten staan
            </Button>
            <Button type="button" variant="destructive" onClick={verwijder}>
              Ja, verwijderen
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
