"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { registerAction } from "../actions";

export function RegisterForm() {
  const [state, action] = useActionState<FormState, FormData>(registerAction, {});
  return (
    <form action={action} className="grid gap-5" noValidate>
      <FormAlert>{state.error}</FormAlert>
      <Field id="name" label="Prénom (facultatif)" errors={state.fieldErrors?.name}>
        <Input name="name" autoComplete="given-name" />
      </Field>
      <Field id="email" label="Adresse e-mail" errors={state.fieldErrors?.email}>
        <Input name="email" type="email" autoComplete="email" inputMode="email" required />
      </Field>
      <Field id="password" label="Mot de passe" hint="10 caractères minimum, lettres et chiffres." errors={state.fieldErrors?.password}>
        <Input name="password" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <div className="grid gap-1.5">
        <label className="flex items-start gap-3 text-sm">
          <Checkbox name="consent" value="on" className="mt-0.5 size-5" aria-describedby="consent-error" />
          <span>
            J&apos;ai lu la{" "}
            <Link href="/confidentialite" className="underline underline-offset-4">
              politique de confidentialité
            </Link>{" "}
            et je comprends que VérifMaPaie est un outil d&apos;aide qui ne remplace pas un expert paie.
          </span>
        </label>
        {state.fieldErrors?.consent && (
          <p id="consent-error" role="alert" className="text-sm font-medium text-gap">
            {state.fieldErrors.consent.join(" ")}
          </p>
        )}
      </div>
      <SubmitButton size="lg" className="w-full">
        Créer mon espace
      </SubmitButton>
      <p className="text-center text-sm text-muted-foreground">
        Déjà inscrit ?{" "}
        <Link href="/connexion" className="font-medium text-foreground underline decoration-marker decoration-2 underline-offset-4">
          Se connecter
        </Link>
      </p>
    </form>
  );
}
