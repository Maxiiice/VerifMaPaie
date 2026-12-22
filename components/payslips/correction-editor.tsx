"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { saveCorrectionsAction } from "@/app/(app)/app/bulletins/actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { PAYSLIP_CODES, type CodeKind } from "@/lib/payslip/codes";
import { cn } from "cn";

export type EditableLine = {
  rawLabel: string;
  code: string | null;
  base: number | null;
  rate: number | null;
  amount: number | null;
  employerRate: number | null;
  employerAmount: number | null;
};

type Totals = { gross: number | null; netBeforeTax: number | null; withholding: number | null; netPaid: number | null; hoursPaid: number | null };

const KIND_LABELS: Record<CodeKind, string> = {
  REMUNERATION: "Rémunération",
  END_OF_CONTRACT: "Fin de contrat",
  DEDUCTION: "Retiré du brut",
  CONTRIBUTION: "Cotisations",
  TAX: "Impôt",
  ADVANCE: "Acomptes",
  EXPENSE: "Frais",
  TOTAL: "Totaux",
  IGNORE: "Autre",
};

const parseNum = (v: string): number | null => {
  const t = v.replace(/[\s\u00a0\u202f€%]/g, "").replace(",", ".");
  if (t === "") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};
const show = (n: number | null) => (n == null ? "" : String(n).replace(".", ","));

function DecimalInput({ value, onChange, label, caption, className }: { value: number | null; onChange: (n: number | null) => void; label: string; caption?: string; className?: string }) {
  const [text, setText] = useState(show(value));
  const invalid = Number.isNaN(parseNum(text));
  const input = (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={text}
      aria-invalid={invalid || undefined}
      className={cn("figures h-10 w-full min-w-0 text-right md:h-10", className)}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNum(e.target.value);
        if (!Number.isNaN(n)) onChange(n);
      }}
    />
  );
  if (!caption) return input;
  // Sur mobile, l'en-tête de colonnes est masqué : chaque champ affiche son nom.
  return (
    <div className="grid min-w-0 gap-0.5">
      <span aria-hidden className="text-[11px] text-muted-foreground lg:hidden">
        {caption}
      </span>
      {input}
    </div>
  );
}

function CodeSelect({ value, onChange, label }: { value: string | null; onChange: (c: string | null) => void; label: string }) {
  const groups = Object.entries(PAYSLIP_CODES).reduce<Record<string, [string, string][]>>((acc, [k, v]) => {
    (acc[v.kind] ??= []).push([k, v.label]);
    return acc;
  }, {});
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className={cn("h-10 w-full rounded-xl border border-input bg-card px-2 text-sm", !value && "border-missing bg-missing-soft text-missing")}
    >
      <option value="">— Non reconnu —</option>
      {Object.entries(groups).map(([kind, opts]) => (
        <optgroup key={kind} label={KIND_LABELS[kind as CodeKind]}>
          {opts.map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

let seq = 0;
const withKey = (l: EditableLine) => ({ ...l, key: `l${++seq}` });

export function CorrectionEditor({
  payslipId,
  initialLines,
  initialTotals,
  contracts,
  contractId: initialContract,
  month: initialMonth,
}: {
  payslipId: string;
  initialLines: EditableLine[];
  initialTotals: Totals;
  contracts: { id: string; label: string }[];
  contractId: string | null;
  month: string;
}) {
  const router = useRouter();
  const formId = useId();
  const [lines, setLines] = useState(() => initialLines.map(withKey));
  const [totals, setTotals] = useState(initialTotals);
  const [contractId, setContractId] = useState(initialContract);
  const [month, setMonth] = useState(initialMonth);
  const [issues, setIssues] = useState<string[] | null>(null);
  const [pending, start] = useTransition();

  const update = (key: string, patch: Partial<EditableLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const save = () =>
    start(async () => {
      setIssues(null);
      const res = await saveCorrectionsAction({
        id: payslipId,
        contractId: contractId || null,
        month,
        totals,
        lines: lines.filter((l) => l.rawLabel.trim()).map((l) => ({ rawLabel: l.rawLabel, code: l.code, base: l.base, rate: l.rate, amount: l.amount, employerRate: l.employerRate, employerAmount: l.employerAmount })),
      });
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else {
        setIssues([res.message, ...(res.issues ?? [])]);
      }
    });

  const totalFields: [keyof Totals, string][] = [
    ["gross", "Salaire brut"],
    ["netBeforeTax", "Net avant impôt"],
    ["withholding", "Prélèvement à la source"],
    ["netPaid", "Net payé"],
    ["hoursPaid", "Heures payées (total)"],
  ];

  return (
    <div className="grid gap-6">
      {issues && (
        <FormAlert>
          {issues[0]}
          {issues.length > 1 && (
            <ul className="mt-1 list-disc pl-4 font-normal">
              {issues.slice(1).map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          )}
        </FormAlert>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`${formId}-c`} className="text-sm font-medium">
            Contrat
          </label>
          <select id={`${formId}-c`} value={contractId ?? ""} onChange={(e) => setContractId(e.target.value || null)} className="h-11 rounded-xl border border-input bg-card px-3">
            <option value="">Aucun</option>
            {contracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`${formId}-m`} className="text-sm font-medium">
            Mois de paie
          </label>
          <Input id={`${formId}-m`} type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </div>
      </div>

      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-semibold">Totaux lus sur le bulletin</legend>
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3 sm:grid-cols-5">
          {totalFields.map(([k, label]) => (
            <label key={k} className="grid gap-1 text-xs text-muted-foreground">
              {label}
              <DecimalInput label={label} value={totals[k]} onChange={(n) => setTotals((t) => ({ ...t, [k]: n }))} />
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Lignes ({lines.length})</legend>
        <div className="hidden grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_repeat(5,minmax(0,1fr))_2.5rem] gap-2 px-1 pb-1 text-xs font-medium text-muted-foreground lg:grid">
          <span>Libellé</span>
          <span>Nature</span>
          <span className="text-right">Base</span>
          <span className="text-right">Taux</span>
          <span className="text-right">Montant</span>
          <span className="text-right">Taux pat.</span>
          <span className="text-right">Mt pat.</span>
          <span />
        </div>
        <ol className="grid gap-2">
          {lines.map((l, i) => (
            <li
              key={l.key}
              className={cn(
                "grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2 rounded-2xl border bg-card p-3 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.6fr)_repeat(5,minmax(0,1fr))_2.5rem] lg:items-center lg:rounded-xl lg:border-0 lg:bg-transparent lg:p-1",
                !l.code && "border-missing/50",
              )}
            >
              <Input aria-label={`Libellé de la ligne ${i + 1}`} value={l.rawLabel} onChange={(e) => update(l.key, { rawLabel: e.target.value })} className="col-span-2 h-10 lg:col-span-1 md:h-10" />
              <div className="col-span-2 lg:col-span-1">
                <CodeSelect label={`Nature de la ligne ${i + 1}`} value={l.code} onChange={(code) => update(l.key, { code })} />
              </div>
              <DecimalInput label={`Base, ligne ${i + 1}`} caption="Base" value={l.base} onChange={(base) => update(l.key, { base })} />
              <DecimalInput label={`Taux, ligne ${i + 1}`} caption="Taux" value={l.rate} onChange={(rate) => update(l.key, { rate })} />
              <DecimalInput label={`Montant, ligne ${i + 1}`} caption="Montant" value={l.amount} onChange={(amount) => update(l.key, { amount })} className="font-semibold" />
              <DecimalInput label={`Taux patronal, ligne ${i + 1}`} caption="Taux patronal" value={l.employerRate} onChange={(employerRate) => update(l.key, { employerRate })} />
              <DecimalInput label={`Montant patronal, ligne ${i + 1}`} caption="Montant patronal" value={l.employerAmount} onChange={(employerAmount) => update(l.key, { employerAmount })} />
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Supprimer la ligne ${i + 1}`} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="justify-self-end">
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ol>
        <Button
          type="button"
          variant="outline"
          className="mt-3"
          onClick={() => setLines((ls) => [...ls, withKey({ rawLabel: "", code: null, base: null, rate: null, amount: null, employerRate: null, employerAmount: null })])}
        >
          <Plus aria-hidden /> Ajouter une ligne
        </Button>
      </fieldset>

      <div className="sticky bottom-20 z-10 flex justify-end lg:bottom-4">
        <Button size="lg" variant="marker" onClick={save} disabled={pending} aria-busy={pending} className="shadow-lg">
          <Save aria-hidden /> {pending ? "Contrôle en cours…" : "Enregistrer et recontrôler"}
        </Button>
      </div>
    </div>
  );
}
