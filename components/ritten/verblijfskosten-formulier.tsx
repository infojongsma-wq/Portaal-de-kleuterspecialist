"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Save } from "lucide-react";

import { bewaarVerblijfskosten } from "@/app/ritten/acties";
import { PrivacyWaarschuwing } from "@/components/privacy-waarschuwing";
import { Button } from "@/components/ui/button";
import { Datumveld } from "@/components/ui/datumveld";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Verblijfskosten } from "@/lib/data/types";
import {
  verblijfskostenSchema,
  type VerblijfskostenFormulier as Waarden,
} from "@/lib/validatie/verblijfskosten";

function leeg(datum: string): Waarden {
  return { id: "", datum, omschrijving: "", bedrag: "", doel: "" };
}

function naarFormulier(declaratie: Verblijfskosten): Waarden {
  return {
    id: declaratie.id,
    datum: declaratie.datum,
    omschrijving: declaratie.omschrijving,
    bedrag: declaratie.bedrag.toFixed(2).replace(".", ","),
    doel: declaratie.doel,
  };
}

/**
 * Verblijfskosten declareren, zoals een hotel (SPEC.md 6.7): datum,
 * omschrijving, bedrag en doel. Een kopie van de bon gaat per mail.
 */
export function VerblijfskostenFormulier({
  declaratie,
  vandaag,
  bonAdres,
  onKlaar,
}: {
  /** De declaratie die wordt gewijzigd, of `null` voor een nieuwe. */
  declaratie: Verblijfskosten | null;
  vandaag: string;
  /** Waar de kopie van de bon heen gaat, of `null` als dat niet is ingesteld. */
  bonAdres: string | null;
  onKlaar: () => void;
}) {
  const router = useRouter();
  const [melding, setMelding] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<Waarden>({
    resolver: zodResolver(verblijfskostenSchema),
    defaultValues: declaratie ? naarFormulier(declaratie) : leeg(vandaag),
  });

  React.useEffect(() => {
    reset(declaratie ? naarFormulier(declaratie) : leeg(vandaag));
    setMelding(null);
  }, [declaratie, vandaag, reset]);

  const datum = watch("datum");

  async function opslaan(waarden: Waarden) {
    let resultaat: Awaited<ReturnType<typeof bewaarVerblijfskosten>>;
    try {
      resultaat = await bewaarVerblijfskosten(waarden);
    } catch {
      setMelding(
        "Opslaan is niet gelukt. Controleer je internetverbinding en probeer het opnieuw.",
      );
      return;
    }
    setMelding(resultaat.melding ?? null);
    if (!resultaat.gelukt) return;

    router.refresh();
    if (declaratie) onKlaar();
    else reset(leeg(waarden.datum));
  }

  return (
    <form onSubmit={handleSubmit(opslaan)} className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">
          {declaratie ? "Verblijfskosten wijzigen" : "Verblijfskosten declareren"}
        </h2>
        {declaratie ? (
          <Button type="button" variant="ghost" size="sm" onClick={onKlaar}>
            Nieuwe declaratie
          </Button>
        ) : null}
      </div>
      <p className="-mt-2 text-sm text-muted-foreground">
        Bijvoorbeeld een hotel als je voor je werk ergens bleef overnachten.
      </p>

      <Veld label="Datum" htmlFor="verblijf-datum" fout={errors.datum?.message}>
        <Datumveld
          id="verblijf-datum"
          waarde={datum}
          onWijzig={(nieuw) => setValue("datum", nieuw, { shouldValidate: true })}
          className="h-10 w-40"
        />
      </Veld>

      <Veld
        label="Omschrijving"
        htmlFor="verblijf-omschrijving"
        fout={errors.omschrijving?.message}
      >
        <Input
          id="verblijf-omschrijving"
          autoComplete="off"
          placeholder="Bijvoorbeeld: hotel, 1 nacht"
          className="h-10"
          {...register("omschrijving")}
        />
      </Veld>

      <Veld label="Bedrag" htmlFor="verblijf-bedrag" fout={errors.bedrag?.message}>
        <div className="relative w-40">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
            €
          </span>
          <Input
            id="verblijf-bedrag"
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            className="h-10 pl-7"
            {...register("bedrag")}
          />
        </div>
      </Veld>

      <Veld
        label="Doel"
        htmlFor="verblijf-doel"
        fout={errors.doel?.message}
        uitleg={<PrivacyWaarschuwing />}
      >
        <Input
          id="verblijf-doel"
          autoComplete="off"
          placeholder="Bijvoorbeeld: tweedaagse training"
          className="h-10"
          {...register("doel")}
        />
      </Veld>

      <p className="flex items-start gap-2 rounded-md bg-secondary px-3 py-2 text-sm">
        <Mail className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          Stuur een kopie van de bon per mail naar{" "}
          {bonAdres ? <strong>{bonAdres}</strong> : "de beheerder"}.
        </span>
      </p>

      {melding ? (
        <p className="text-sm text-muted-foreground" role="status">
          {melding}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={isSubmitting}>
          <Save aria-hidden />
          {isSubmitting ? "Bezig met opslaan…" : declaratie ? "Wijziging opslaan" : "Declaratie opslaan"}
        </Button>
        {declaratie ? (
          <Button type="button" variant="ghost" onClick={onKlaar}>
            Annuleren
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function Veld({
  label,
  htmlFor,
  fout,
  uitleg,
  children,
}: {
  label: string;
  htmlFor: string;
  fout?: string;
  uitleg?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
      </Label>
      {children}
      {uitleg}
      {fout ? (
        <p className="text-xs text-destructive" role="alert">
          {fout}
        </p>
      ) : null}
    </div>
  );
}
