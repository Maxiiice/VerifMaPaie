"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveExpenseAction } from "@/app/(app)/app/heures/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";

const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

export function ExpenseForm({ contracts, today }: { contracts: { id: string; label: string }[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveExpenseAction, {});
  const [kind, setKind] = useState("MEAL");
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} action={action} className="grid gap-4">
      <FormAlert>{state.error}</FormAlert>
      {state.ok && <FormAlert tone="success">{state.message}</FormAlert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="x-contract" label="Contrat" errors={e.contractId}>
          <select name="contractId" className={selectCls}>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="x-date" label="Date" errors={e.date}>
          <Input name="date" type="date" defaultValue={today} required />
        </Field>
        <Field id="x-kind" label="Type" errors={e.kind}>
          <select name="kind" className={selectCls} value={kind} onChange={(ev) => setKind(ev.target.value)}>
            <option value="MEAL">Panier repas</option>
            <option value="KM">Kilomètres</option>
            <option value="OTHER">Autre frais</option>
          </select>
        </Field>
        <Field id="x-qty" label={kind === "KM" ? "Kilomètres" : kind === "MEAL" ? "Nombre de paniers" : "Quantité"} errors={e.quantity}>
          <Input name="quantity" type="number" step="0.01" min="0" inputMode="decimal" defaultValue={kind === "MEAL" ? 1 : undefined} required />
        </Field>
        {kind === "OTHER" && (
          <Field id="x-amount" label="Montant (€)" errors={e.amount}>
            <Input name="amount" type="number" step="0.01" min="0" inputMode="decimal" />
          </Field>
        )}
        <Field id="x-note" label="Note" errors={e.note} className={kind === "OTHER" ? "" : "sm:col-span-2"}>
          <Input name="note" maxLength={300} />
        </Field>
      </div>
      <p className="text-xs text-muted-foreground">Paniers et kilomètres sont valorisés avec les montants saisis dans votre profil de paie.</p>
      <SubmitButton>Ajouter</SubmitButton>
    </form>
  );
}
