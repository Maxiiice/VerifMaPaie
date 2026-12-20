"use client";

import { useActionState } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { resetPasswordAction } from "../../actions";

export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState<FormState, FormData>(resetPasswordAction, {});
  return (
    <form action={action} className="grid gap-5">
      <FormAlert>{state.error}</FormAlert>
      <input type="hidden" name="token" value={token} />
      <Field id="password" label="Nouveau mot de passe" hint="10 caractères minimum, lettres et chiffres." errors={state.fieldErrors?.password}>
        <Input name="password" type="password" autoComplete="new-password" required />
      </Field>
      <SubmitButton size="lg" className="w-full">
        Enregistrer
      </SubmitButton>
    </form>
  );
}
