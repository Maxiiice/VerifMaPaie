"use client";

import { Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { newClientId } from "@/lib/offline/queue";
import { saveOps } from "@/lib/offline/save";
import { ENTRY_KIND_LABELS } from "@/lib/site";
import { breakMinutesOf, resolvePauses, type PauseInput } from "@/lib/time/breaks";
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
  /** Pauses avec leurs heures */
  pauses?: PauseInput[];
  /** Pause sans horaire (minutes), en plus des pauses avec horaire */
  breakMinutes: number;
  kind: Kind;
  note?: string | null;
};

const minutesBetween = (a: string, b: string) => {
  const [ah, am] = a.split(":").map(Number);
  const [bh, bm] = b.split(":").map(Number);
  const d = bh * 60 + bm - (ah * 60 + am);
  return d <= 0 ? d + 24 * 60 : d;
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
  const [pauseError, setPauseError] = useState<{ index: number; message: string } | null>(null);
  const [showUntimed, setShowUntimed] = useState(values.breakMinutes > 0);
  const pauses = v.pauses ?? [];
  const setPause = (i: number, patch: Partial<PauseInput>) => set("pauses", pauses.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  function addPause() {
    // Proposée au milieu du poste, 30 minutes
    const mid = (Number(v.startTime.slice(0, 2)) * 60 + Number(v.startTime.slice(3)) + Math.floor(minutesBetween(v.startTime, v.endTime) / 2)) % (24 * 60);
    const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    set("pauses", [...pauses, { startTime: hm(mid), endTime: hm(mid + 30) }]);
  }
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const missions = useMemo(() => contracts.find((c) => c.id === v.contractId)?.missions ?? [], [contracts, v.contractId]);
  const set = <K extends keyof EntryFormValues>(k: K, val: EntryFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  // Saisie tapée avant que la page soit interactive (réseau ou téléphone lent) : React garde le texte affiché
  // sans prévenir l'état du formulaire, qui l'écraserait à la frappe suivante. On le reprend une fois prêt.
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const patch: Partial<EntryFormValues> = {};
    for (const k of ["date", "startTime", "endTime"] as const) {
      const typed = form.querySelector<HTMLInputElement>(`#${k}`)?.value;
      if (typed && typed !== initial[k]) patch[k] = typed;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- synchronisation unique avec le DOM après hydratation
    if (Object.keys(patch).length) setV((p) => ({ ...p, ...patch }));
  }, [initial]);

  // Les pages visitées restent en mémoire (Cache Components) : en quittant la page, on repart des valeurs
  // d'origine, pour qu'une nouvelle saisie ne reprenne pas la précédente.
  useLayoutEffect(() => {
    return () => {
      setV(initial);
      setErrors({});
      setPlageError(null);
      setPauseError(null);
      setShowUntimed(initial.breakMinutes > 0);
    };
  }, [initial]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    // Une seule plage : un poste de nuit qui passe minuit reste un seul pointage (fin le lendemain).
    const built = buildShiftRanges(v.date, [{ startTime: v.startTime, endTime: v.endTime, breakMinutes: 0 }]);
    if (!built.ok) {
      setPlageError(built.message);
      setErrors({});
      return;
    }
    setPlageError(null);
    const range = built.ranges[0];
    const placed = resolvePauses(range.start, range.end, v.date, pauses);
    if (!placed.ok) {
      setPauseError({ index: placed.index, message: placed.message });
      setErrors({});
      return;
    }
    setPauseError(null);
    const untimed = showUntimed ? Math.max(0, Math.round(v.breakMinutes || 0)) : 0;
    const ops = [range].map((r) => ({
      type: "upsertEntry" as const,
      clientId: v.clientId ?? newClientId(),
      contractId: v.contractId ?? "",
      missionId: v.missionId || null,
      start: r.start.toISOString(),
      end: r.end.toISOString(),
      breakMinutes: breakMinutesOf(placed.breaks) + untimed,
      breaks: placed.breaks.map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString() })),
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
    <form ref={formRef} onSubmit={submit} className="grid gap-5" noValidate>
      {(Object.keys(errors).length > 0 || plageError || pauseError) && <FormAlert>Vérifiez les champs signalés.</FormAlert>}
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
      <fieldset className="grid gap-3" aria-describedby="pauses-hint">
        <legend className="mb-1.5 text-sm font-medium">Pauses non payées</legend>
        {pauses.map((pa, i) => {
          const err = pauseError?.index === i ? [pauseError.message] : undefined;
          return (
            <div key={i} role="group" aria-label={`Pause ${i + 1}`} className="grid gap-2 rounded-2xl border bg-background/60 p-3">
              <div className="flex items-center justify-between text-sm font-medium">
                <span>
                  Pause {i + 1} <span className="font-normal text-muted-foreground">· {minutesBetween(pa.startTime, pa.endTime)} min</span>
                </span>
                <Button type="button" variant="ghost" size="sm" onClick={() => set("pauses", pauses.filter((_, j) => j !== i))} aria-label={`Retirer la pause ${i + 1}`}>
                  <X aria-hidden /> Retirer
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field id={`pause-start-${i}`} label="Pause de" errors={err}>
                  <Input type="time" value={pa.startTime} onChange={(e) => setPause(i, { startTime: e.target.value })} required />
                </Field>
                <Field id={`pause-end-${i}`} label="jusqu'à">
                  <Input type="time" value={pa.endTime} onChange={(e) => setPause(i, { endTime: e.target.value })} required />
                </Field>
              </div>
            </div>
          );
        })}
        <Button type="button" variant="outline" onClick={addPause} disabled={pauses.length >= 12}>
          <Plus aria-hidden /> Ajouter une pause non payée
        </Button>
        {showUntimed ? (
          <Field id="breakMinutes" label="Autre pause, sans horaire (minutes)" errors={errors.breakMinutes}>
            <Input type="number" inputMode="numeric" min={0} max={720} step={5} value={v.breakMinutes} onChange={(e) => set("breakMinutes", Number(e.target.value))} />
          </Field>
        ) : (
          <button type="button" className="justify-self-start text-sm text-muted-foreground underline underline-offset-4" onClick={() => setShowUntimed(true)}>
            Je ne connais pas l&apos;heure de la pause, seulement sa durée
          </button>
        )}
        <p id="pauses-hint" className="text-xs text-muted-foreground">
          Temps où vous avez dépointé, retiré du temps de travail à l&apos;heure exacte : une pause de 23:45 à 00:15 un dimanche ôte 15 min au
          dimanche et 15 min au lundi.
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
