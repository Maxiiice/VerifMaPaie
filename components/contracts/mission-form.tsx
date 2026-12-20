"use client";

import { useActionState, useEffect, useRef } from "react";
import { saveMissionAction } from "@/app/(app)/app/contrats/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";

export function MissionForm({ contractId }: { contractId: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveMissionAction, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  const e = state.fieldErrors ?? {};
  return (
    <form ref={ref} action={action} className="grid gap-4">
      <FormAlert>{state.error}</FormAlert>
      {state.ok && <FormAlert tone="success">{state.message}</FormAlert>}
      <input type="hidden" name="contractId" value={contractId} />
      <Field id="m-label" label="Nom de la mission" errors={e.label}>
        <Input name="label" required />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="m-client" label="Entreprise utilisatrice" errors={e.clientCompany}>
          <Input name="clientCompany" />
        </Field>
        <Field id="m-location" label="Lieu" errors={e.location}>
          <Input name="location" />
        </Field>
        <Field id="m-start" label="Début" errors={e.startDate}>
          <Input name="startDate" type="date" required />
        </Field>
        <Field id="m-end" label="Fin" errors={e.endDate}>
          <Input name="endDate" type="date" />
        </Field>
      </div>
      <SubmitButton variant="secondary">Ajouter la mission</SubmitButton>
    </form>
  );
}
