"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveTemplateAction } from "@/app/(app)/app/heures/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { ENTRY_KIND_LABELS } from "@/lib/site";
import type { FormState } from "@/lib/validation/auth";

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];
const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

export function TemplateForm({ contracts }: { contracts: { id: string; label: string }[] }) {
  const [state, action] = useActionState<FormState, FormData>(saveTemplateAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} action={action} className="grid gap-4">
      <FormAlert>{state.error}</FormAlert>
      {state.ok && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field id="t-name" label="Nom du modèle" hint="Ex. « Équipe du matin »" errors={e.name}>
        <Input name="name" required />
      </Field>
      <Field id="t-contract" label="Contrat" errors={e.contractId}>
        <select name="contractId" className={selectCls}>
          {contracts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Jours</legend>
        <div className="grid grid-cols-7 gap-1.5">
          {DAYS.map((d, i) => (
            <label key={d} className="cursor-pointer">
              <input type="checkbox" name="weekdays" value={i + 1} defaultChecked={i < 5} className="peer sr-only" />
              <span className="grid h-11 place-items-center rounded-xl bg-muted text-sm font-medium transition-colors peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                {d}
              </span>
            </label>
          ))}
        </div>
        {e.weekdays && <p className="mt-1 text-sm text-gap">{e.weekdays.join(" ")}</p>}
      </fieldset>
      <div className="grid grid-cols-3 gap-3">
        <Field id="t-start" label="Début" errors={e.startTime}>
          <Input name="startTime" type="time" defaultValue="08:00" required />
        </Field>
        <Field id="t-end" label="Fin" errors={e.endTime}>
          <Input name="endTime" type="time" defaultValue="16:00" required />
        </Field>
        <Field id="t-break" label="Pause (min)" errors={e.breakMinutes}>
          <Input name="breakMinutes" type="number" min={0} step={5} defaultValue={30} />
        </Field>
      </div>
      <Field id="t-kind" label="Type d'heures" errors={e.kind}>
        <select name="kind" className={selectCls}>
          {Object.entries(ENTRY_KIND_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Field>
      <SubmitButton>Enregistrer le modèle</SubmitButton>
    </form>
  );
}
