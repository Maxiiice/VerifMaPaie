"use client";

import Link from "next/link";
import { Suspense, use, useActionState, useEffect, useRef } from "react";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { loginAction } from "../actions";

export type LoginParams = { next?: string; notice?: string };

/** Paramètres lus dans l'URL : seuls eux attendent, le formulaire est affiché tout de suite et n'est jamais remplacé. */
function FromUrl({ params, part }: { params: Promise<LoginParams>; part: "next" | "notice" }) {
  const p = use(params);
  if (part === "next") return <input type="hidden" name="next" value={p.next ?? ""} />;
  return p.notice ? <FormAlert tone="success">{p.notice}</FormAlert> : null;
}

export function LoginForm({ next, withTotp = false, params }: { next?: string; withTotp?: boolean; params?: Promise<LoginParams> }) {
  const [state, action] = useActionState<FormState, FormData>(loginAction, {});
  const needsTotp = withTotp || state.message === "totp_required" || state.message === "totp_invalid";
  // Champs non contrôlés (une saisie faite avant l'hydratation est gardée). React vide le formulaire
  // après l'action : on remet e-mail et mot de passe quand seul le code de vérification manque.
  const form = useRef<HTMLFormElement>(null);
  const saved = useRef({ email: "", password: "" });
  useEffect(() => {
    const f = form.current;
    if (!f) return;
    const field = (n: string) => f.elements.namedItem(n) as HTMLInputElement | null;
    if (state.message === "totp_required" || state.message === "totp_invalid") {
      const e = field("email");
      const pw = field("password");
      if (e && !e.value) e.value = saved.current.email;
      if (pw && !pw.value) pw.value = saved.current.password;
      field("totp")?.focus();
    } else if (state.error) {
      const e = field("email");
      if (e && !e.value) e.value = saved.current.email;
    }
  }, [state]);
  return (
    <form
      ref={form}
      action={action}
      onSubmit={(e) => {
        const fd = new FormData(e.currentTarget);
        saved.current = { email: String(fd.get("email") ?? ""), password: String(fd.get("password") ?? "") };
      }}
      className="grid gap-5"
      noValidate
    >
      {params && (
        <Suspense fallback={null}>
          <FromUrl params={params} part="notice" />
        </Suspense>
      )}
      <FormAlert>{state.error}</FormAlert>
      {params ? (
        <Suspense fallback={null}>
          <FromUrl params={params} part="next" />
        </Suspense>
      ) : (
        <input type="hidden" name="next" value={next ?? ""} />
      )}
      <Field id="email" label="Adresse e-mail" errors={state.fieldErrors?.email}>
        <Input name="email" type="email" autoComplete="email" inputMode="email" required />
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
