"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { requestResetAction } from "../actions";

export function ForgotForm() {
  const [state, action] = useActionState<FormState, FormData>(requestResetAction, {});
  return (
    <form action={action} className="grid gap-5">
      <FormAlert>{state.error}</FormAlert>
      {state.ok && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field id="email" label="Adresse e-mail" errors={state.fieldErrors?.email}>
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <SubmitButton size="lg" className="w-full">
        Envoyer le lien
      </SubmitButton>
    </form>
  );
}
