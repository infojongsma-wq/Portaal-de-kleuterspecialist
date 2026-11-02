"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CalendarArrowUp, Trash2 } from "lucide-react";

import { verplaatsAfspraak, verwijderAfspraak } from "@/app/afspraken/acties";
import { Button } from "@/components/ui/button";
import { Datumveld } from "@/components/ui/datumveld";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { Afspraak } from "@/lib/data/types";

/** Een afspraak, met de school erbij als die bekend is. */
type GekozenAfspraak = Afspraak & { klant?: { naam: string } | null };
import { formatteerDatum } from "@/lib/formatteer";

function omschrijving(afspraak: GekozenAfspraak): string {
  const wat = afspraak.klant
    ? `${afspraak.titel} bij ${afspraak.klant.naam}`
    : afspraak.titel;
  return afspraak.datum ? `${wat}, ${formatteerDatum(afspraak.datum)}` : wat;
}

/**
 * Boven de agenda, zodra er een afspraak is aangeklikt (SPEC.md 6.2):
 * verplaatsen naar een andere datum, of verwijderen. Voor als iets op de
 * verkeerde dag staat of dubbel is ingepland.
 */
export function AfspraakActiebalk({
  afspraak,
  onVerwijderd,
}: {
  afspraak: GekozenAfspraak;
  onVerwijderd: () => void;
}) {
  const [verplaatsen, setVerplaatsen] = React.useState(false);
  const [verwijderen, setVerwijderen] = React.useState(false);

  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-md bg-secondary px-3 py-2">
      <p className="text-sm">
        <span className="text-muted-foreground">Gekozen: </span>
        <span className="font-medium">{omschrijving(afspraak)}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setVerplaatsen(true)}
        >
          <CalendarArrowUp aria-hidden />
          Verplaatsen
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="text-destructive"
          onClick={() => setVerwijderen(true)}
        >
          <Trash2 aria-hidden />
          Verwijderen
        </Button>
      </div>

      <VerplaatsDialoog
        afspraak={afspraak}
        open={verplaatsen}
        onOpenChange={setVerplaatsen}
      />
      <VerwijderDialoog
        afspraak={afspraak}
        open={verwijderen}
        onOpenChange={setVerwijderen}
        onVerwijderd={onVerwijderd}
      />
    </div>
  );
}

function VerplaatsDialoog({
  afspraak,
  open,
  onOpenChange,
}: {
  afspraak: GekozenAfspraak;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [datum, setDatum] = React.useState(afspraak.datum ?? "");
  const [bezig, setBezig] = React.useState(false);
  const [melding, setMelding] = React.useState<string | null>(null);

  // Elke keer dat de vraag opengaat, begint hij bij de huidige datum.
  function wissel(nieuw: boolean) {
    if (nieuw) {
      setDatum(afspraak.datum ?? "");
      setMelding(null);
    }
    onOpenChange(nieuw);
  }

  async function verplaats() {
    setBezig(true);
    setMelding(null);
    try {
      const resultaat = await verplaatsAfspraak({ afspraakId: afspraak.id, datum });
      if (!resultaat.gelukt) {
        setMelding(resultaat.melding ?? "Dat ging mis.");
        return;
      }
      onOpenChange(false);
      router.refresh();
    } catch {
      setMelding("Het portaal is niet bereikbaar. Probeer het zo nog eens.");
    } finally {
      setBezig(false);
    }
  }

  const kanVerplaatsen = /^\d{4}-\d{2}-\d{2}$/.test(datum) && datum !== afspraak.datum;

  return (
    <Dialog open={open} onOpenChange={wissel}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Afspraak verplaatsen</DialogTitle>
          <DialogDescription>
            {omschrijving(afspraak)}. Het dagdeel en de tijden blijven staan; de
            voorbereiding schuift mee.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-1.5">
          <Label htmlFor="verplaats-datum">Nieuwe datum</Label>
          <Datumveld
            id="verplaats-datum"
            waarde={datum}
            onWijzig={setDatum}
            className="h-10 w-40"
          />
        </div>
        {melding ? (
          <p className="text-sm text-destructive" role="alert">
            {melding}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Niet verplaatsen
          </Button>
          <Button type="button" onClick={verplaats} disabled={!kanVerplaatsen || bezig}>
            {bezig ? "Bezig…" : "Verplaatsen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Eerst vragen, dan pas verwijderen. Is de training al als gedaan afgevinkt,
 * dan zegt de vraag erbij dat hij ook uit Trainingen gedaan verdwijnt.
 */
export function VerwijderDialoog({
  afspraak,
  open,
  onOpenChange,
  onVerwijderd,
}: {
  afspraak: GekozenAfspraak;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onVerwijderd: () => void;
}) {
  const router = useRouter();
  const [bezig, setBezig] = React.useState(false);
  const [melding, setMelding] = React.useState<string | null>(null);

  async function verwijder() {
    setBezig(true);
    setMelding(null);
    try {
      const resultaat = await verwijderAfspraak(afspraak.id);
      if (!resultaat.gelukt) {
        setMelding(resultaat.melding ?? "Dat ging mis.");
        return;
      }
      onOpenChange(false);
      onVerwijderd();
      router.refresh();
    } catch {
      setMelding("Het portaal is niet bereikbaar. Probeer het zo nog eens.");
    } finally {
      setBezig(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nieuw) => {
        if (nieuw) setMelding(null);
        onOpenChange(nieuw);
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Afspraak verwijderen?</DialogTitle>
          <DialogDescription>
            {omschrijving(afspraak)}. Dit kun je niet ongedaan maken.
            {afspraak.status === "voltooid"
              ? " Deze training staat als gedaan afgevinkt; hij verdwijnt dan ook uit Trainingen gedaan bij de beheerder."
              : ""}
          </DialogDescription>
        </DialogHeader>
        {melding ? (
          <p className="text-sm text-destructive" role="alert">
            {melding}
          </p>
        ) : null}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            Nee, laten staan
          </Button>
          <Button type="button" variant="destructive" onClick={verwijder} disabled={bezig}>
            {bezig ? "Bezig…" : "Ja, verwijderen"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
