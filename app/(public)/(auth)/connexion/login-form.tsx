"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { loginAction } from "../actions";

export function LoginForm({ next, withTotp = false, notice }: { next?: string; withTotp?: boolean; notice?: string }) {
  const [state, action] = useActionState<FormState, FormData>(loginAction, {});
  const [email, setEmail] = useState("");
  const needsTotp = withTotp || state.message === "totp_required" || state.message === "totp_invalid";
  return (
    <form action={action} className="grid gap-5" noValidate>
      {notice && <FormAlert tone="success">{notice}</FormAlert>}
      <FormAlert>{state.error}</FormAlert>
      <input type="hidden" name="next" value={next ?? ""} />
      <Field id="email" label="Adresse e-mail" errors={state.fieldErrors?.email}>
        <Input name="email" type="email" autoComplete="email" inputMode="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field id="password" label="Mot de passe" errors={state.fieldErrors?.password}>
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {needsTotp && (
        <Field id="totp" label="Code de vérification (6 chiffres)" hint="Ouvrez votre application d'authentification.">
          <Input name="totp" inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required />
        </Field>
      )}
      <SubmitButton size="lg" className="w-full">
        Se connecter
      </SubmitButton>
      {!withTotp && (
        <div className="flex flex-col gap-2 text-center text-sm text-muted-foreground">
          <Link href="/mot-de-passe-oublie" className="underline-offset-4 hover:underline">
            Mot de passe oublié ?
          </Link>
          <span>
            Pas encore de compte ?{" "}
            <Link href="/inscription" className="font-medium text-foreground underline decoration-marker decoration-2 underline-offset-4">
              Créer un espace
            </Link>
          </span>
        </div>
      )}
    </form>
  );
}
