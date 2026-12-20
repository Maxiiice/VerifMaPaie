"use client";

import { useActionState, useRef, useState } from "react";
import { FileUp, Lock } from "lucide-react";
import { uploadPayslipAction } from "@/app/(app)/app/bulletins/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { cn } from "cn";

const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

export function UploadForm({ contracts, defaultContractId }: { contracts: { id: string; label: string }[]; defaultContractId?: string }) {
  const [state, action] = useActionState<FormState, FormData>(uploadPayslipAction, {});
  const [fileName, setFileName] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const e = state.fieldErrors ?? {};

  return (
    <form action={action} className="grid gap-5">
      <FormAlert>{state.error}</FormAlert>
      <div>
        <label
          htmlFor="file"
          onDragOver={(ev) => {
            ev.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(ev) => {
            ev.preventDefault();
            setDrag(false);
            const f = ev.dataTransfer.files[0];
            if (f && input.current) {
              const dt = new DataTransfer();
              dt.items.add(f);
              input.current.files = dt.files;
              setFileName(f.name);
            }
          }}
          className={cn(
            "perforated flex cursor-pointer flex-col items-center gap-3 rounded-3xl border-2 border-dashed bg-card px-6 py-10 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/50",
            drag ? "border-marker bg-marker/10" : "border-border hover:border-foreground/40",
            e.file && "border-gap",
          )}
        >
          <span className="grid size-14 place-items-center rounded-2xl bg-marker text-marker-ink">
            <FileUp className="size-6" aria-hidden />
          </span>
          <span className="text-lg font-semibold">{fileName ?? "Déposez votre bulletin ici"}</span>
          <span className="text-sm text-muted-foreground">{fileName ? "Cliquez pour changer de fichier" : "PDF, photo ou scan (PNG, JPEG, WebP) · 10 Mo maximum"}</span>
          <input
            ref={input}
            id="file"
            name="file"
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            capture="environment"
            required
            className="sr-only"
            aria-describedby={e.file ? "file-error" : undefined}
            onChange={(ev) => setFileName(ev.target.files?.[0]?.name ?? null)}
          />
        </label>
        {e.file && (
          <p id="file-error" role="alert" className="mt-2 text-sm font-medium text-gap">
            {e.file.join(" ")}
          </p>
        )}
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="contractId" label="Contrat concerné" hint="Pour comparer avec vos heures et votre profil de paie.">
          <select name="contractId" defaultValue={defaultContractId ?? contracts[0]?.id ?? ""} className={selectCls}>
            <option value="">Aucun (contrôle interne seulement)</option>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="month" label="Mois de paie" hint="Laissez vide : il sera lu sur le bulletin.">
          <Input name="month" type="month" />
        </Field>
      </div>

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
        Le fichier est chiffré (AES-256) dès sa réception et lu uniquement sur notre serveur : il n&apos;est envoyé à aucun service tiers.
      </p>
      <SubmitButton size="lg" pendingLabel="Lecture du bulletin… (jusqu'à 30 s pour une photo)">
        Analyser le bulletin
      </SubmitButton>
    </form>
  );
}
