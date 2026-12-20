"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";
import { cn } from "cn";

/** Formulaire d'administration générique : erreurs et confirmation affichées en tête. */
export function ActionForm({
  action,
  children,
  submitLabel,
  variant = "default",
  className,
  resetOnSuccess = false,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: React.ReactNode;
  submitLabel: string;
  variant?: "default" | "destructive" | "outline" | "marker";
  className?: string;
  resetOnSuccess?: boolean;
}) {
  const [state, formAction] = useActionState<FormState, FormData>(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  const errors = Object.entries(state.fieldErrors ?? {}).flatMap(([k, v]) => (v ?? []).map((m) => `${k} : ${m}`));
  return (
    <form ref={ref} action={formAction} className={cn("grid gap-3", className)}>
      <FormAlert>
        {state.error || errors.length ? (
          <>
            {state.error}
            {errors.length > 0 && (
              <ul className="list-disc pl-4 font-normal">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </FormAlert>
      <FormAlert tone="success">{state.ok ? (state.message ?? "Enregistré.") : null}</FormAlert>
      {children}
      <SubmitButton variant={variant} className="w-fit">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}
