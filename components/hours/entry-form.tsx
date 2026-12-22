"use client";

import { useRouter } from "next/navigation";
import { useLayoutEffect, useMemo, useState, useTransition } from "react";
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


const selectCls = "h-12 w-full rounded-xl border border-input bg-card px-3 text-base md:h-11 md:text-[0.95rem]";

type Props = { contracts: { id: string; label: string; missions: { id: string; label: string }[] }[]; values: EntryFormValues };

/** Un autre jour ou un autre pointage : formulaire neuf. */
export function EntryForm(props: Props) {
  return <EntryFormInner key={`${props.values.date}|${props.values.clientId ?? ""}`} {...props} />;
}

function EntryFormInner({ contracts, values }: Props) {
  const router = useRouter();
  const [initial] = useState<EntryFormValues>(() => ({ ...values, contractId: values.contractId ?? contracts[0]?.id }));
  const [v, setV] = useState<EntryFormValues>(initial);
  const [plageError, setPlageError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const missions = useMemo(() => contracts.find((c) => c.id === v.contractId)?.missions ?? [], [contracts, v.contractId]);
  const set = <K extends keyof EntryFormValues>(k: K, val: EntryFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  // Les pages visitées restent en mémoire (Cache Components) : en quittant la page, on repart des valeurs
  // d'origine, pour qu'une nouvelle saisie ne reprenne pas la précédente.
  useLayoutEffect(() => {
    return () => {
      setV(initial);
      setErrors({});
      setPlageError(null);
    };
  }, [initial]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Une seule plage : un poste de nuit qui passe minuit reste un seul pointage (fin le lendemain).
    const built = buildShiftRanges(v.date, [{ startTime: v.startTime, endTime: v.endTime, breakMinutes: v.breakMinutes }]);
    if (!built.ok) {
      setPlageError(built.message);
      setErrors({});
      return;
    }
    setPlageError(null);
    const ops = built.ranges.map((r) => ({
      type: "upsertEntry" as const,
      clientId: v.clientId ?? newClientId(),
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
        toast.success(r.status === "queued" ? "Enregistré sur l'appareil — synchronisation au retour du réseau." : "Pointage enregistré.");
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
      <Field id="date" label="Jour">
        <Input type="date" value={v.date} onChange={(e) => set("date", e.target.value)} required />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field id="startTime" label="Début" errors={plageError ? [plageError] : errors.start}>
          <Input type="time" value={v.startTime} onChange={(e) => set("startTime", e.target.value)} required />
        </Field>
        <Field id="endTime" label="Fin" hint={v.endTime < v.startTime ? "Fin le lendemain (nuit)." : undefined} errors={errors.end}>
          <Input type="time" value={v.endTime} onChange={(e) => set("endTime", e.target.value)} required />
        </Field>
      </div>
      <Field
        id="breakMinutes"
        label="Pause non payée (minutes)"
        hint="Coupure, repas… : temps où vous avez dépointé. Il est retiré du temps de travail."
        errors={errors.breakMinutes}
      >
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          max={720}
          step={5}
          value={v.breakMinutes}
          onChange={(e) => set("breakMinutes", Number(e.target.value))}
        />
      </Field>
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
        <p className="text-xs text-muted-foreground">Dimanches et jours fériés sont détectés automatiquement ; la nuit aussi quand la plage de nuit est renseignée dans le profil de paie.</p>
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
