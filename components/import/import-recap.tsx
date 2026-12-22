"use client";

import { useState, useTransition } from "react";
import { validateImportAction } from "@/app/(app)/app/import/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { CONTRACT_LABELS } from "@/lib/site";

type Type = keyof typeof CONTRACT_LABELS;
export type RecapVersion = { effectiveFrom: string; summary: string[]; changes: string[] };
export type RecapMission = { label: string; startDate: string; endDate: string | null };
export type RecapContract = {
  key: string;
  type: Type;
  label: string;
  employerName: string;
  clientCompany: string | null;
  startDate: string;
  endDate: string | null;
  weeklyHours: number;
  weeklyHoursGuessed: boolean;
  payslipCount: number;
  sources: string[];
  versions: RecapVersion[];
  missions: RecapMission[];
};

const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";
const dmy = (k: string) => k.split("-").reverse().join("/");

export function ImportRecap({ contracts }: { contracts: RecapContract[] }) {
  const [rows, setRows] = useState(() => contracts.map((c) => ({ ...c, include: true })));
  const [error, setError] = useState<{ message: string; issues?: string[] } | null>(null);
  const [pending, start] = useTransition();
  const set = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await validateImportAction({
        contracts: rows.map((c) => ({
          key: c.key,
          include: c.include,
          type: c.type,
          label: c.label,
          employerName: c.employerName,
          clientCompany: c.clientCompany || null,
          startDate: c.startDate,
          endDate: c.endDate || null,
          weeklyHours: Number(c.weeklyHours),
        })),
      });
      if (r && !r.ok) setError({ message: r.message, issues: r.issues });
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6">
      {error && (
        <FormAlert>
          {error.message}
          {error.issues?.length ? <span className="block">{error.issues.join(" · ")}</span> : null}
        </FormAlert>
      )}
      {rows.map((c, i) => (
        <section key={c.key} aria-labelledby={`c-${i}`} className="grid gap-4 rounded-3xl border bg-card p-5 shadow-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id={`c-${i}`} className="text-lg font-semibold [overflow-wrap:anywhere]">
                {c.label || "Contrat"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {c.payslipCount} bulletin(s) · {c.versions.length} version(s) de profil de paie
                {c.missions.length > 0 && ` · ${c.missions.length} mission(s)`}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={c.include} onChange={(e) => set(i, { include: e.target.checked })} className="size-5 accent-foreground" />
              Créer ce contrat
            </label>
          </div>

          {c.include && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id={`label-${i}`} label="Nom du contrat">
                  <Input value={c.label} onChange={(e) => set(i, { label: e.target.value })} maxLength={120} required />
                </Field>
                <Field id={`type-${i}`} label="Type de contrat">
                  <select className={selectCls} value={c.type} onChange={(e) => set(i, { type: e.target.value as Type })}>
                    {(Object.keys(CONTRACT_LABELS) as Type[]).map((t) => (
                      <option key={t} value={t}>
                        {CONTRACT_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id={`emp-${i}`} label="Employeur ou agence">
                  <Input value={c.employerName} onChange={(e) => set(i, { employerName: e.target.value })} maxLength={160} required />
                </Field>
                <Field id={`client-${i}`} label="Entreprise utilisatrice (facultatif)">
                  <Input value={c.clientCompany ?? ""} onChange={(e) => set(i, { clientCompany: e.target.value })} maxLength={160} />
                </Field>
                <Field id={`start-${i}`} label="Début">
                  <Input type="date" value={c.startDate} onChange={(e) => set(i, { startDate: e.target.value })} required />
                </Field>
                <Field id={`end-${i}`} label="Fin (facultatif)">
                  <Input type="date" value={c.endDate ?? ""} onChange={(e) => set(i, { endDate: e.target.value || null })} />
                </Field>
                <Field
                  id={`hours-${i}`}
                  label="Heures par semaine"
                  hint={c.weeklyHoursGuessed ? "Déduit des bulletins : vérifiez avec votre contrat." : "Lu dans le contrat."}
                >
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={1}
                    max={60}
                    step={0.5}
                    value={c.weeklyHours}
                    onChange={(e) => set(i, { weeklyHours: Number(e.target.value) })}
                    required
                  />
                </Field>
              </div>

              {c.versions.length > 0 ? (
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Profil de paie, mois par mois</h3>
                  <ol className="grid gap-2 text-sm">
                    {c.versions.map((v) => (
                      <li key={v.effectiveFrom} className="rounded-xl bg-muted/50 px-3 py-2">
                        <p className="font-medium">À partir du {dmy(v.effectiveFrom)}</p>
                        <p className="text-muted-foreground">{v.summary.join(" · ") || "Aucun taux lu"}</p>
                        {v.changes.length > 0 && <p className="text-xs">Changement : {v.changes.join(", ")}</p>}
                      </li>
                    ))}
                  </ol>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Seules les valeurs lues sur vos bulletins sont reprises ; vous pourrez compléter chaque profil ensuite (paliers d&apos;heures
                    supplémentaires, plage de nuit…).
                  </p>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Aucun bulletin lisible pour ce contrat : le profil de paie restera à remplir.</p>
              )}
              {c.missions.length > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-semibold">Missions lues dans les contrats de mission</h3>
                  <ul className="grid gap-1.5 text-sm">
                    {c.missions.map((m, j) => (
                      <li key={`${m.startDate}-${j}`} className="flex flex-wrap justify-between gap-x-3 rounded-xl bg-muted/50 px-3 py-2">
                        <span className="font-medium [overflow-wrap:anywhere]">{m.label}</span>
                        <span className="figures text-muted-foreground">
                          {dmy(m.startDate)} → {m.endDate ? dmy(m.endDate) : "…"}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">Elles seront créées dans ce contrat ; vous pourrez y rattacher vos pointages.</p>
                </div>
              )}
              <details className="text-sm text-muted-foreground">
                <summary className="cursor-pointer">Documents utilisés ({c.sources.length})</summary>
                <ul className="mt-1 list-disc pl-5 [overflow-wrap:anywhere]">
                  {c.sources.map((s, j) => (
                    <li key={`${s}-${j}`}>{s}</li>
                  ))}
                </ul>
              </details>
            </>
          )}
        </section>
      ))}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Création en cours…" : "Valider et créer"}
      </Button>
    </form>
  );
}
