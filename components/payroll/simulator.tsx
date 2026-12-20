"use client";

import { useId, useMemo, useState } from "react";
import { ArrowDownUp } from "lucide-react";
import { ExpectedLines } from "@/components/payroll/expected-lines";
import { Input } from "@/components/ui/input";
import { formatEuro } from "@/lib/format";
import { grossFromNet, payFromGross } from "@/lib/payroll/engine";
import { profileParamsSchema, type ProfileParams } from "@/lib/payroll/profile-schema";
import { cn } from "cn";

const parse = (v: string) => {
  const t = v.replace(/[\s\u00a0\u202f€%]/g, "").replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

function NumberInput({ label, value, onChange, suffix, hint }: { label: string; value: string; onChange: (v: string) => void; suffix: string; hint?: string }) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <Input id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="figures pr-10" aria-describedby={hint ? `${id}-h` : undefined} />
        <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted-foreground">{suffix}</span>
      </div>
      {hint && (
        <p id={`${id}-h`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Simulateur brut ↔ net. Sans profil : l'utilisateur saisit son taux global de cotisations et son taux
 * de PAS, lus sur son bulletin. Avec profils : les cotisations détaillées du contrat sont utilisées.
 */
export function Simulator({ profiles }: { profiles?: { id: string; label: string; params: ProfileParams }[] }) {
  const [mode, setMode] = useState<"gross" | "net">("gross");
  const [amount, setAmount] = useState("");
  const [contrib, setContrib] = useState("");
  const [pas, setPas] = useState("");
  const [profileId, setProfileId] = useState(profiles?.[0]?.id ?? "");
  const selectId = useId();

  const params: ProfileParams | null = useMemo(() => {
    if (profiles?.length) return profiles.find((p) => p.id === profileId)?.params ?? null;
    const c = parse(contrib);
    if (c == null) return null;
    return profileParamsSchema.parse({
      contributions: [{ id: "global", label: "Cotisations salariales (taux global)", baseKind: "GROSS", employeeRate: c }],
      withholdingRatePercent: parse(pas),
    });
  }, [profiles, profileId, contrib, pas]);

  const value = parse(amount);
  const result = useMemo(() => {
    if (!params || value == null) return null;
    const gross = mode === "gross" ? value : grossFromNet(value, params);
    return gross == null ? null : payFromGross(gross, params);
  }, [params, value, mode]);

  const missingContrib = params != null && params.contributions.every((c) => c.employeeRate == null);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
      <div className="grid h-fit gap-5 rounded-3xl border bg-card p-5 shadow-card sm:p-6">
        <div role="radiogroup" aria-label="Sens du calcul" className="grid grid-cols-2 rounded-2xl bg-muted p-1">
          {(
            [
              ["gross", "Brut → net"],
              ["net", "Net → brut"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              className={cn("min-h-11 rounded-xl text-sm font-semibold transition-colors", mode === m ? "bg-card shadow-sm" : "text-muted-foreground hover:text-foreground")}
            >
              {label}
            </button>
          ))}
        </div>
        <NumberInput label={mode === "gross" ? "Salaire brut mensuel" : "Net avant impôt souhaité"} value={amount} onChange={setAmount} suffix="€" />
        {profiles?.length ? (
          <div className="grid gap-1.5">
            <label htmlFor={selectId} className="text-sm font-medium">
              Profil de paie utilisé
            </label>
            <select id={selectId} value={profileId} onChange={(e) => setProfileId(e.target.value)} className="h-12 rounded-xl border border-input bg-card px-3 md:h-11">
              {profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">Les cotisations détaillées et le taux de PAS de ce profil sont appliqués.</p>
          </div>
        ) : (
          <>
            <NumberInput
              label="Taux global de cotisations salariales"
              value={contrib}
              onChange={setContrib}
              suffix="%"
              hint="Sur votre bulletin : total des cotisations salariales ÷ salaire brut × 100."
            />
            <NumberInput label="Taux de prélèvement à la source" value={pas} onChange={setPas} suffix="%" hint="Indiqué sur votre bulletin ou votre espace impots.gouv. Facultatif." />
          </>
        )}
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ArrowDownUp className="mt-0.5 size-4 shrink-0" aria-hidden />
          Aucun taux n&apos;est fixé d&apos;avance : le calcul utilise uniquement les valeurs que vous saisissez.
        </p>
      </div>

      <section aria-live="polite" aria-label="Résultat de la simulation" className="rounded-3xl border bg-card p-5 shadow-card sm:p-6">
        {!result ? (
          <p className="text-muted-foreground">
            {!params ? "Saisissez votre taux de cotisations pour lancer la simulation." : missingContrib ? "Le profil choisi n'a pas de cotisations paramétrées." : "Saisissez un montant."}
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-4">
              <div className="rounded-2xl bg-muted p-4">
                <dt className="text-sm text-muted-foreground">Brut</dt>
                <dd className="figures text-2xl font-semibold">{formatEuro(result.gross)}</dd>
              </div>
              <div className="rounded-2xl bg-ink p-4 text-paper dark:bg-marker dark:text-marker-ink">
                <dt className="text-sm opacity-80">{result.withholding == null ? "Net avant impôt" : "Net payé"}</dt>
                <dd className="figures text-2xl font-semibold">{formatEuro(result.netPaid ?? result.netBeforeTax)}</dd>
              </div>
            </dl>
            <div className="mt-5">
              <ExpectedLines result={result} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
