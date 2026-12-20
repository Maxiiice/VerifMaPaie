"use client";

import { useActionState } from "react";
import { setToleranceAction } from "@/app/(app)/app/bulletins/actions";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import type { FormState } from "@/lib/validation/auth";

export function ToleranceForm({ payslipId, toleranceCents }: { payslipId: string; toleranceCents: number }) {
  const [state, action] = useActionState<FormState, FormData>(setToleranceAction, {});
  const err = state.fieldErrors?.tolerance?.join(" ") ?? state.error;
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={payslipId} />
      <label htmlFor="tolerance" className="text-sm font-medium">
        Tolérance d&apos;arrondi
      </label>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Input id="tolerance" name="tolerance" type="number" min="0" max="100" step="0.01" inputMode="decimal" defaultValue={(toleranceCents / 100).toFixed(2)} className="figures pr-8" aria-describedby="tolerance-hint" />
          <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted-foreground">€</span>
        </div>
        <SubmitButton variant="outline" pendingLabel="…">
          Appliquer
        </SubmitButton>
      </div>
      <p id="tolerance-hint" className="text-xs text-muted-foreground">
        Écart en dessous duquel une ligne est considérée comme juste.
      </p>
      {err && (
        <p role="alert" className="text-sm font-medium text-gap">
          {err}
        </p>
      )}
      {state.ok && (
        <p role="status" className="text-sm text-ok">
          {state.message}
        </p>
      )}
    </form>
  );
}
