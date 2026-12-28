"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { saveProfileAction } from "@/app/(app)/app/contrats/[id]/profil/actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import type { Bonus, Contribution, ProfileParams } from "@/lib/payroll/profile-schema";
import { cn } from "cn";

/* ---------- Champs ---------- */

function parseNum(v: string): number | null {
  const t = v.replace(/\s/g, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
}

const show = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));

function NumField({
  label,
  value,
  onChange,
  suffix,
  hint,
  className,
  compact,
}: {
  label: string;
  value: number | null;
  onChange: (v: number | null) => void;
  suffix?: string;
  hint?: string;
  className?: string;
  compact?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(show(value));
  const invalid = Number.isNaN(parseNum(text));
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className={cn("text-sm font-medium", compact && "text-xs text-muted-foreground")}>
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          inputMode="decimal"
          value={text}
          aria-invalid={invalid || undefined}
          aria-describedby={hint ? `${id}-h` : undefined}
          placeholder="non paramétré"
          className={cn("pr-10", value == null && !invalid && "border-dashed bg-muted/40")}
          onChange={(e) => {
            setText(e.target.value);
            const n = parseNum(e.target.value);
            if (!Number.isNaN(n)) onChange(n);
          }}
        />
        {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted-foreground">{suffix}</span>}
      </div>
      {hint && (
        <p id={`${id}-h`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {invalid && <p className="text-xs font-medium text-gap">Nombre invalide</p>}
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border bg-card p-5 shadow-card sm:p-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      <div className="mt-5 grid gap-5">{children}</div>
    </section>
  );
}

const uid = () => Math.random().toString(36).slice(2, 10);
const selectCls = "h-11 w-full rounded-xl border border-input bg-card px-3 text-sm";

/* ---------- Éditeur ---------- */

export function ProfileEditor({
  contractId,
  contractType,
  initial,
  defaultEffectiveFrom,
  sourcePayslipId,
  changedKeys = [],
}: {
  contractId: string;
  contractType: string;
  initial: ProfileParams;
  defaultEffectiveFrom: string;
  sourcePayslipId?: string;
  changedKeys?: string[];
}) {
  const router = useRouter();
  const [p, setP] = useState<ProfileParams>(initial);
  const [effectiveFrom, setEffectiveFrom] = useState(defaultEffectiveFrom);
  const [issues, setIssues] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const set = <K extends keyof ProfileParams>(k: K, v: ProfileParams[K]) => setP((prev) => ({ ...prev, [k]: v }));
  const changed = (k: string) => changedKeys.includes(k);
  const ring = (k: string) => (changed(k) ? "rounded-2xl p-2 -m-2 ring-2 ring-missing" : undefined);

  const updateList = <T,>(key: "contributions" | "bonuses", i: number, patch: Partial<T>) =>
    setP((prev) => ({ ...prev, [key]: (prev[key] as T[]).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  function save() {
    start(async () => {
      const r = await saveProfileAction({ contractId, effectiveFrom, params: p, sourcePayslipId });
      if (r.ok) {
        toast.success(r.message);
        setIssues([]);
        router.push(`/app/contrats/${contractId}`);
        router.refresh();
      } else {
        setIssues(r.issues ?? [r.message]);
        toast.error(r.message);
      }
    });
  }

  const isInterim = contractType === "INTERIM";
  const isFixedTerm = ["CDD", "SAISONNIER"].includes(contractType);
  const isPartTime = contractType === "TEMPS_PARTIEL";

  return (
    <div className="grid gap-6">
      <FormAlert>{issues.length ? issues.join(" · ") : null}</FormAlert>

      <Section title="Date d'effet" description="Une nouvelle date crée une nouvelle version ; les mois antérieurs gardent l'ancienne.">
        <div className="grid gap-1.5 sm:max-w-xs">
          <label htmlFor="effectiveFrom" className="text-sm font-medium">
            Applicable à partir du
          </label>
          <Input id="effectiveFrom" type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
        </div>
      </Section>

      <Section title="Rémunération de base" description="Recopiez les valeurs de votre bulletin. Taux horaire ou salaire mensualisé, selon ce qui y figure.">
        <div className="grid gap-5 sm:grid-cols-3">
          <div className={ring("hourlyRate")}>
            <NumField label="Taux horaire brut" suffix="€" value={p.hourlyRate} onChange={(v) => set("hourlyRate", v)} />
          </div>
          <div className={ring("monthlySalary")}>
            <NumField label="Salaire mensuel brut" suffix="€" value={p.monthlySalary} onChange={(v) => set("monthlySalary", v)} hint="Si vous êtes mensualisé" />
          </div>
          <NumField label="Heures mensuelles" suffix="h" value={p.monthlyHours} onChange={(v) => set("monthlyHours", v)} hint="Base du salaire mensuel" />
        </div>
      </Section>

      <Section title="Heures supplémentaires" description="Seuils hebdomadaires et majorations, tels qu'ils apparaissent sur votre bulletin ou votre accord d'entreprise.">
        {p.overtimeTiers.map((t, i) => (
          <div key={i} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-3">
            <NumField compact label="À partir de (h/sem.)" value={t.fromHours} onChange={(v) => set("overtimeTiers", p.overtimeTiers.map((x, j) => (j === i ? { ...x, fromHours: v ?? 0 } : x)))} />
            <NumField compact label="Jusqu'à (vide = sans limite)" value={t.toHours} onChange={(v) => set("overtimeTiers", p.overtimeTiers.map((x, j) => (j === i ? { ...x, toHours: v } : x)))} />
            <NumField compact label="Majoration" suffix="%" value={t.ratePercent} onChange={(v) => set("overtimeTiers", p.overtimeTiers.map((x, j) => (j === i ? { ...x, ratePercent: v } : x)))} />
            <Button variant="ghost" size="icon" aria-label="Supprimer la tranche" onClick={() => set("overtimeTiers", p.overtimeTiers.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => {
            const last = p.overtimeTiers.at(-1);
            set("overtimeTiers", [...p.overtimeTiers, { fromHours: last?.toHours ?? 0, toHours: null, ratePercent: null }]);
          }}
        >
          <Plus aria-hidden /> Ajouter une tranche
        </Button>
      </Section>

      {(isPartTime || p.complementaryTiers.length > 0) && (
        <Section title="Heures complémentaires (temps partiel)" description="Tranches exprimées en % de votre durée contractuelle hebdomadaire.">
          {p.complementaryTiers.map((t, i) => (
            <div key={i} className="grid grid-cols-[1fr_1fr_auto] items-end gap-3">
              <NumField compact label="Jusqu'à (% du contrat)" suffix="%" value={t.upToPercentOfContract} onChange={(v) => set("complementaryTiers", p.complementaryTiers.map((x, j) => (j === i ? { ...x, upToPercentOfContract: v ?? 0 } : x)))} />
              <NumField compact label="Majoration" suffix="%" value={t.ratePercent} onChange={(v) => set("complementaryTiers", p.complementaryTiers.map((x, j) => (j === i ? { ...x, ratePercent: v } : x)))} />
              <Button variant="ghost" size="icon" aria-label="Supprimer la tranche" onClick={() => set("complementaryTiers", p.complementaryTiers.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden />
              </Button>
            </div>
          ))}
          <Button variant="outline" className="justify-self-start" onClick={() => set("complementaryTiers", [...p.complementaryTiers, { upToPercentOfContract: 0, ratePercent: null }])}>
            <Plus aria-hidden /> Ajouter une tranche
          </Button>
        </Section>
      )}

      <Section title="Majorations et astreinte">
        {!p.nightWindow && (
          <p className="mb-4 text-sm text-muted-foreground">
            Sans plage de nuit, les heures de nuit ne sont pas détectées. Elle figure dans votre contrat ou votre convention collective ; à
            défaut d&apos;accord, le Code du travail retient 21 h – 6 h.{" "}
            <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={() => set("nightWindow", { start: "21:00", end: "06:00" })}>
              Utiliser 21:00 – 06:00
            </button>
          </p>
        )}
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <label htmlFor="nw-start" className="text-sm font-medium">
                Nuit : début
              </label>
              <Input id="nw-start" type="time" value={p.nightWindow?.start ?? ""} onChange={(e) => set("nightWindow", e.target.value ? { start: e.target.value, end: p.nightWindow?.end ?? e.target.value } : null)} />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="nw-end" className="text-sm font-medium">
                Nuit : fin
              </label>
              <Input id="nw-end" type="time" value={p.nightWindow?.end ?? ""} onChange={(e) => p.nightWindow && set("nightWindow", { ...p.nightWindow, end: e.target.value })} disabled={!p.nightWindow} />
            </div>
          </div>
          <div className={ring("nightRatePercent")}>
            <NumField label="Majoration de nuit" suffix="%" value={p.nightRatePercent} onChange={(v) => set("nightRatePercent", v)} />
          </div>
          <div className={ring("sundayRatePercent")}>
            <NumField label="Majoration du dimanche" suffix="%" value={p.sundayRatePercent} onChange={(v) => set("sundayRatePercent", v)} />
          </div>
          <div className={ring("holidayRatePercent")}>
            <NumField label="Majoration jour férié" suffix="%" value={p.holidayRatePercent} onChange={(v) => set("holidayRatePercent", v)} />
          </div>
          <div className={ring("onCallHourlyAmount")}>
            <NumField label="Astreinte (par heure)" suffix="€" value={p.onCallHourlyAmount} onChange={(v) => set("onCallHourlyAmount", v)} />
          </div>
        </div>
      </Section>

      <Section
        title="Fin de contrat ou de mission"
        description={isInterim ? "IFM et ICCP figurent sur vos bulletins d'intérim." : isFixedTerm ? "Indemnité de précarité et congés payés de fin de CDD." : "Laissez vide si non concerné."}
      >
        <div className="grid gap-5 sm:grid-cols-3">
          <div className={ring("ifmPercent")}>
            <NumField label="IFM" suffix="%" value={p.ifmPercent} onChange={(v) => set("ifmPercent", v)} />
          </div>
          <div className={ring("iccpPercent")}>
            <NumField label="ICCP" suffix="%" value={p.iccpPercent} onChange={(v) => set("iccpPercent", v)} />
          </div>
          <div className={ring("precarityPercent")}>
            <NumField label="Précarité" suffix="%" value={p.precarityPercent} onChange={(v) => set("precarityPercent", v)} />
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Versement</legend>
          <div className="flex flex-wrap gap-2">
            {(["MONTHLY", "AT_END"] as const).map((m) => (
              <label key={m} className="cursor-pointer">
                <input type="radio" name="eoc" className="peer sr-only" checked={p.endOfContractPayment === m} onChange={() => set("endOfContractPayment", m)} />
                <span className="inline-flex h-10 items-center rounded-full bg-muted px-4 text-sm peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-3 peer-focus-visible:ring-ring/40">
                  {m === "MONTHLY" ? "Chaque mois" : "À la fin du contrat / de la mission"}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      </Section>

      <Section title="Cotisations salariales" description="Une ligne par cotisation de votre bulletin. Seule la part salariale est contrôlée ; la part patronale est indicative.">
        <div className={ring("socialCeilingMonthly")}>
          <NumField className="sm:max-w-xs" label="Plafond mensuel" suffix="€" value={p.socialCeilingMonthly} onChange={(v) => set("socialCeilingMonthly", v)} hint="Utilisé par les cotisations « plafonnées »" />
        </div>
        {p.contributions.map((c, i) => (
          <div key={c.id} className={cn("grid gap-3 rounded-2xl border p-4", changed(`contrib:${c.label}`) && "ring-2 ring-missing")}>
            <div className="flex items-end gap-3">
              <div className="grid flex-1 gap-1.5">
                <label className="text-xs text-muted-foreground" htmlFor={`c-${c.id}`}>
                  Libellé
                </label>
                <Input id={`c-${c.id}`} value={c.label} onChange={(e) => updateList<Contribution>("contributions", i, { label: e.target.value })} />
              </div>
              <Button variant="ghost" size="icon" aria-label={`Supprimer ${c.label}`} onClick={() => set("contributions", p.contributions.filter((_, j) => j !== i))}>
                <Trash2 aria-hidden />
              </Button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="grid gap-1.5">
                <label className="text-xs text-muted-foreground" htmlFor={`cb-${c.id}`}>
                  Assiette
                </label>
                <select id={`cb-${c.id}`} className={selectCls} value={c.baseKind} onChange={(e) => updateList<Contribution>("contributions", i, { baseKind: e.target.value as Contribution["baseKind"] })}>
                  <option value="GROSS">Brut total</option>
                  <option value="CAPPED">Brut plafonné</option>
                  <option value="ABOVE_CEILING">Au-delà du plafond</option>
                  <option value="GROSS_PERCENT">% du brut</option>
                  <option value="OVERTIME">Heures supplémentaires</option>
                </select>
              </div>
              {c.baseKind === "GROSS_PERCENT" && (
                <NumField compact label="% du brut" suffix="%" value={c.basePercent} onChange={(v) => updateList<Contribution>("contributions", i, { basePercent: v })} />
              )}
              <NumField compact label="Taux salarial" suffix="%" value={c.employeeRate} onChange={(v) => updateList<Contribution>("contributions", i, { employeeRate: v })} />
              <NumField compact label="Taux patronal" suffix="%" value={c.employerRate} onChange={(v) => updateList<Contribution>("contributions", i, { employerRate: v })} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-current" checked={c.addBackToTaxable} onChange={(e) => updateList<Contribution>("contributions", i, { addBackToTaxable: e.target.checked })} />
              Non déductible (réintégrée dans le net imposable)
            </label>
          </div>
        ))}
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => set("contributions", [...p.contributions, { id: uid(), label: "Nouvelle cotisation", baseKind: "GROSS", basePercent: null, employeeRate: null, employerRate: null, addBackToTaxable: false }])}
        >
          <Plus aria-hidden /> Ajouter une cotisation
        </Button>
      </Section>

      <Section title="Primes">
        {p.bonuses.map((b, i) => (
          <div key={b.id} className="grid gap-3 rounded-2xl border p-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
            <div className="grid gap-1.5">
              <label className="text-xs text-muted-foreground" htmlFor={`b-${b.id}`}>
                Libellé
              </label>
              <Input id={`b-${b.id}`} value={b.label} onChange={(e) => updateList<Bonus>("bonuses", i, { label: e.target.value })} />
            </div>
            <div className="grid gap-1.5">
              <label className="text-xs text-muted-foreground" htmlFor={`bk-${b.id}`}>
                Calcul
              </label>
              <select id={`bk-${b.id}`} className={selectCls} value={b.kind} onChange={(e) => updateList<Bonus>("bonuses", i, { kind: e.target.value as Bonus["kind"] })}>
                <option value="FIXED">Forfait mensuel</option>
                <option value="PER_HOUR">Par heure travaillée</option>
                <option value="PER_DAY">Par jour travaillé</option>
              </select>
            </div>
            <NumField compact label="Montant" suffix="€" value={b.amount} onChange={(v) => updateList<Bonus>("bonuses", i, { amount: v })} />
            <Button variant="ghost" size="icon" aria-label={`Supprimer ${b.label}`} onClick={() => set("bonuses", p.bonuses.filter((_, j) => j !== i))}>
              <Trash2 aria-hidden />
            </Button>
            <div className="flex flex-wrap gap-4 text-sm sm:col-span-4">
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={b.subjectToContributions} onChange={(e) => updateList<Bonus>("bonuses", i, { subjectToContributions: e.target.checked })} />
                Soumise à cotisations
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" className="size-4" checked={b.includedInEndOfContract} onChange={(e) => updateList<Bonus>("bonuses", i, { includedInEndOfContract: e.target.checked })} />
                Comprise dans l&apos;assiette IFM / ICCP / précarité
              </label>
            </div>
          </div>
        ))}
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => set("bonuses", [...p.bonuses, { id: uid(), label: "Nouvelle prime", kind: "FIXED", amount: null, subjectToContributions: true, includedInEndOfContract: true }])}
        >
          <Plus aria-hidden /> Ajouter une prime
        </Button>
      </Section>

      <Section title="Impôt, frais et congés">
        <div className="grid gap-5 sm:grid-cols-3">
          <div className={ring("withholdingRatePercent")}>
            <NumField label="Taux de prélèvement à la source" suffix="%" value={p.withholdingRatePercent} onChange={(v) => set("withholdingRatePercent", v)} />
          </div>
          <div className={ring("mealAllowanceAmount")}>
            <NumField label="Indemnité de panier" suffix="€" value={p.mealAllowanceAmount} onChange={(v) => set("mealAllowanceAmount", v)} />
          </div>
          <div className={ring("kmRate")}>
            <NumField label="Indemnité kilométrique" suffix="€/km" value={p.kmRate} onChange={(v) => set("kmRate", v)} />
          </div>
          <NumField label="CP acquis par mois" suffix="j" value={p.paidLeaveDaysPerMonth} onChange={(v) => set("paidLeaveDaysPerMonth", v)} />
          <NumField label="RTT acquis par mois" suffix="j" value={p.rttDaysPerMonth} onChange={(v) => set("rttDaysPerMonth", v)} />
        </div>
      </Section>

      <div className="pb-safe sticky bottom-24 z-20 flex justify-end lg:bottom-6">
        <Button size="lg" className="shadow-float" onClick={save} disabled={pending}>
          {pending ? "Enregistrement…" : "Valider ce profil"}
        </Button>
      </div>
    </div>
  );
}
