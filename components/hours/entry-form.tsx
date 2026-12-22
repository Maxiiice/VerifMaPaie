"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { newClientId } from "@/lib/offline/queue";
import { saveOps } from "@/lib/offline/save";
import { ENTRY_KIND_LABELS } from "@/lib/site";
import { buildShiftRanges } from "@/lib/time/shifts";
import { upsertEntryOp } from "@/lib/validation/entries";

type Kind = keyof typeof ENTRY_KIND_LABELS;
export type EntryFormValues = {
  clientId?: string;
  contractId?: string;
  missionId?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  kind: Kind;
  note?: string | null;
};

type Plage = { key: string; startTime: string; endTime: string; breakMinutes: number };
let seq = 0;
const plageKey = () => `p${++seq}`;

const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

export function EntryForm({
  contracts,
  values,
}: {
  contracts: { id: string; label: string; missions: { id: string; label: string }[] }[];
  values: EntryFormValues;
}) {
  const router = useRouter();
  const [v, setV] = useState<EntryFormValues>({ ...values, contractId: values.contractId ?? contracts[0]?.id });
  const [plages, setPlages] = useState<Plage[]>(() => [
    { key: plageKey(), startTime: values.startTime, endTime: values.endTime, breakMinutes: values.breakMinutes },
  ]);
  const [plageError, setPlageError] = useState<{ index: number; message: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const missions = useMemo(() => contracts.find((c) => c.id === v.contractId)?.missions ?? [], [contracts, v.contractId]);
  const set = <K extends keyof EntryFormValues>(k: K, val: EntryFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const setPlage = (i: number, patch: Partial<Plage>) => setPlages((ps) => ps.map((pl, j) => (j === i ? { ...pl, ...patch } : pl)));

  function addCoupure() {
    setPlages((ps) => {
      const last = ps.at(-1)!;
      // Reprise proposée 1 h après la fin de la plage précédente, pour 4 h.
      const [h, m] = last.endTime.split(":").map(Number);
      const at = (d: number) => `${String((h + d) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
      return [...ps, { key: plageKey(), startTime: at(1), endTime: at(5), breakMinutes: 0 }];
    });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const built = buildShiftRanges(v.date, plages);
    if (!built.ok) {
      setPlageError({ index: built.index, message: built.message });
      setErrors({});
      return;
    }
    setPlageError(null);
    const ops = built.ranges.map((r, i) => ({
      type: "upsertEntry" as const,
      // En modification, la première plage reste le pointage d'origine ; les suivantes sont créées.
      clientId: i === 0 && v.clientId ? v.clientId : newClientId(),
      contractId: v.contractId ?? "",
      missionId: v.missionId || null,
      start: r.start.toISOString(),
      end: r.end.toISOString(),
      breakMinutes: r.breakMinutes,
      kind: v.kind,
      note: v.note || null,
      source: "MANUAL" as const,
    }));
    for (const op of ops) {
      const parsed = upsertEntryOp.safeParse(op);
      if (!parsed.success) {
        setErrors(parsed.error.flatten().fieldErrors as Record<string, string[]>);
        return;
      }
    }
    setErrors({});
    start(async () => {
      try {
        const r = await saveOps(ops);
        toast.success(r.status === "queued" ? "Enregistré sur l'appareil — synchronisation au retour du réseau." : ops.length > 1 ? `${ops.length} plages enregistrées.` : "Pointage enregistré.");
        router.push(`/app/heures?jour=${v.date}`);
        router.refresh();
      } catch (err) {
        toast.error((err as Error).message);
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      {(Object.keys(errors).length > 0 || plageError) && <FormAlert>Vérifiez les champs signalés.</FormAlert>}
      {contracts.length > 1 && (
        <Field id="contractId" label="Contrat" errors={errors.contractId}>
          <select className={selectCls} value={v.contractId} onChange={(e) => (set("contractId", e.target.value), set("missionId", null))}>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {missions.length > 0 && (
        <Field id="missionId" label="Mission">
          <select className={selectCls} value={v.missionId ?? ""} onChange={(e) => set("missionId", e.target.value || null)}>
            <option value="">Sans mission précise</option>
            {missions.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field id="date" label="Jour" errors={errors.start}>
        <Input type="date" value={v.date} onChange={(e) => set("date", e.target.value)} required />
      </Field>
      <fieldset className="grid gap-3" aria-describedby="plages-hint">
        <legend className="mb-1.5 text-sm font-medium">Horaires</legend>
        {plages.map((pl, i) => {
          const overnight = pl.endTime < pl.startTime;
          const err = plageError?.index === i ? [plageError.message] : undefined;
          return (
            <div key={pl.key} className="grid gap-3 rounded-2xl border bg-background/60 p-3" role="group" aria-label={`Plage ${i + 1}`}>
              {plages.length > 1 && (
                <div className="flex items-center justify-between text-sm font-medium">
                  <span>{i === 0 ? "Plage 1" : `Reprise ${i}`}</span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setPlages((ps) => ps.filter((_, j) => j !== i))} aria-label={`Supprimer la plage ${i + 1}`}>
                    <X aria-hidden /> Retirer
                  </Button>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <Field id={`start-${i}`} label="Début" errors={err}>
                  <Input type="time" value={pl.startTime} onChange={(e) => setPlage(i, { startTime: e.target.value })} required />
                </Field>
                <Field id={`end-${i}`} label="Fin" hint={overnight ? "Fin le lendemain (nuit)." : undefined}>
                  <Input type="time" value={pl.endTime} onChange={(e) => setPlage(i, { endTime: e.target.value })} required />
                </Field>
              </div>
              <Field id={`break-${i}`} label="Pause dans cette plage (minutes)" errors={i === 0 ? errors.breakMinutes : undefined}>
                <Input
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={720}
                  step={5}
                  value={pl.breakMinutes}
                  onChange={(e) => setPlage(i, { breakMinutes: Number(e.target.value) })}
                />
              </Field>
            </div>
          );
        })}
        <Button type="button" variant="outline" onClick={addCoupure} disabled={plages.length >= 6}>
          <Plus aria-hidden /> Ajouter une coupure
        </Button>
        <p id="plages-hint" className="text-xs text-muted-foreground">
          Journée coupée : vous dépointez, puis reprenez. Chaque plage garde ses vraies heures pour le calcul de nuit, dimanche et jours fériés.
        </p>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1.5 text-sm font-medium">Type d&apos;heures</legend>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(ENTRY_KIND_LABELS) as Kind[]).map((k) => (
            <label key={k} className="cursor-pointer">
              <input type="radio" name="kind" value={k} checked={v.kind === k} onChange={() => set("kind", k)} className="peer sr-only" />
              <span className="inline-flex h-10 items-center rounded-full bg-muted px-4 text-sm transition-colors peer-checked:bg-marker peer-checked:font-semibold peer-checked:text-marker-ink peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                {ENTRY_KIND_LABELS[k]}
              </span>
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Dimanches et jours fériés sont détectés automatiquement ; la nuit aussi si la plage est paramétrée.</p>
      </fieldset>
      <Field id="note" label="Note (facultatif)" errors={errors.note}>
        <Textarea value={v.note ?? ""} onChange={(e) => set("note", e.target.value)} maxLength={500} rows={2} />
      </Field>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Enregistrement…" : values.clientId ? "Enregistrer les modifications" : "Ajouter le pointage"}
      </Button>
    </form>
  );
}
