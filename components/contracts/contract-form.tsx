"use client";

import { useActionState } from "react";
import { saveContractAction } from "@/app/(app)/app/contrats/actions";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { CONTRACT_LABELS } from "@/lib/site";
import type { FormState } from "@/lib/validation/auth";

export type ContractFormValues = {
  id?: string;
  type?: keyof typeof CONTRACT_LABELS;
  label?: string;
  employerName?: string;
  clientCompany?: string | null;
  startDate?: string;
  endDate?: string | null;
  weeklyHours?: number;
  holidayRegion?: "STANDARD" | "ALSACE_MOSELLE";
};

const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

export function ContractForm({ values = {}, next, submitLabel = "Enregistrer" }: { values?: ContractFormValues; next?: string; submitLabel?: string }) {
  const [state, action] = useActionState<FormState, FormData>(saveContractAction, {});
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid gap-5">
      <FormAlert>{state.error}</FormAlert>
      {values.id && <input type="hidden" name="id" value={values.id} />}
      {next && <input type="hidden" name="next" value={next} />}
      <Field id="type" label="Type de contrat" errors={e.type}>
        <select name="type" defaultValue={values.type ?? "INTERIM"} className={selectCls}>
          {Object.entries(CONTRACT_LABELS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </Field>
      <Field id="label" label="Nom du contrat" hint="Pour vous y retrouver, ex. « Intérim Logistique Nord »." errors={e.label}>
        <Input name="label" defaultValue={values.label} required />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="employerName" label="Employeur ou agence d'intérim" errors={e.employerName}>
          <Input name="employerName" defaultValue={values.employerName} required autoComplete="organization" />
        </Field>
        <Field id="clientCompany" label="Entreprise utilisatrice (intérim)" errors={e.clientCompany}>
          <Input name="clientCompany" defaultValue={values.clientCompany ?? ""} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="startDate" label="Début" errors={e.startDate}>
          <Input name="startDate" type="date" defaultValue={values.startDate} required />
        </Field>
        <Field id="endDate" label="Fin (si prévue)" errors={e.endDate}>
          <Input name="endDate" type="date" defaultValue={values.endDate ?? ""} />
        </Field>
        <Field id="weeklyHours" label="Heures par semaine" hint="Durée inscrite au contrat." errors={e.weeklyHours}>
          <Input name="weeklyHours" type="number" step="0.25" min="1" max="60" inputMode="decimal" defaultValue={values.weeklyHours} required />
        </Field>
      </div>
      <Field id="holidayRegion" label="Calendrier des jours fériés" errors={e.holidayRegion}>
        <select name="holidayRegion" defaultValue={values.holidayRegion ?? "STANDARD"} className={selectCls}>
          <option value="STANDARD">France (11 jours fériés)</option>
          <option value="ALSACE_MOSELLE">Alsace-Moselle (+ Vendredi saint, 26 décembre)</option>
        </select>
      </Field>
      <SubmitButton size="lg">{submitLabel}</SubmitButton>
    </form>
  );
}
