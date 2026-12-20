"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveLeaveAction } from "@/app/(app)/app/conges/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";

const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

export function LeaveForm({ contracts, today }: { contracts: { id: string; label: string }[]; today: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveLeaveAction, {});
  const form = useRef<HTMLFormElement>(null);
  const e = state.fieldErrors ?? {};
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="grid gap-4">
      <FormAlert>{state.error}</FormAlert>
      <FormAlert tone="success">{state.ok ? state.message : null}</FormAlert>
      <Field id="leave-contract" label="Contrat" errors={e.contractId}>
        <select name="contractId" className={selectCls} defaultValue={contracts[0]?.id}>
          {contracts.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id="leave-kind" label="Compteur">
          <select name="kind" className={selectCls}>
            <option value="CP">Congés payés</option>
            <option value="RTT">RTT</option>
          </select>
        </Field>
        <Field id="leave-movement" label="Opération">
          <select name="movement" className={selectCls}>
            <option value="TAKEN">Jours pris</option>
            <option value="ADJUST">Report / ajustement (+)</option>
          </select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field id="leave-date" label="Date" errors={e.date}>
          <Input name="date" type="date" defaultValue={today} required />
        </Field>
        <Field id="leave-days" label="Jours" errors={e.days}>
          <Input name="days" type="number" min="0.5" max="60" step="0.5" inputMode="decimal" required />
        </Field>
      </div>
      <Field id="leave-note" label="Note (facultatif)">
        <Input name="note" maxLength={200} />
      </Field>
      <SubmitButton>Enregistrer</SubmitButton>
    </form>
  );
}
