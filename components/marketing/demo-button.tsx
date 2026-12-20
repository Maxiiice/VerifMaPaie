"use client";

import { useActionState } from "react";
import { startDemoAction } from "@/app/(public)/demo/actions";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";

export function DemoButton() {
  const [state, action] = useActionState<FormState, FormData>(startDemoAction, {});
  return (
    <form action={action} className="grid gap-3">
      <FormAlert>{state.error}</FormAlert>
      <SubmitButton size="xl" variant="marker" pendingLabel="Préparation de la démo…">
        Lancer la démo
      </SubmitButton>
    </form>
  );
}
