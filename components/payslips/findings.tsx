import { CircleCheck, CircleDashed, CircleHelp, CircleX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatEuro, formatNumber } from "@/lib/format";
import { groupOf, type FindingStatus } from "@/lib/payslip/check";
import { cn } from "cn";

export type FindingView = { id: string; code: string; status: FindingStatus; label: string; expected: number | null; actual: number | null; explanation: string };

export const STATUS_META: Record<FindingStatus, { label: string; variant: "ok" | "gap" | "missing" | "unset"; Icon: typeof CircleCheck; tone: string }> = {
  OK: { label: "OK", variant: "ok", Icon: CircleCheck, tone: "text-ok" },
  MISMATCH: { label: "Écart", variant: "gap", Icon: CircleX, tone: "text-gap" },
  MISSING: { label: "Manquant", variant: "missing", Icon: CircleHelp, tone: "text-missing" },
  UNCONFIGURED: { label: "Non paramétré", variant: "unset", Icon: CircleDashed, tone: "text-unset" },
};

const GROUPS = [
  { key: "EXPECTED", title: "Comparaison avec votre paie attendue" },
  { key: "HOURS", title: "Heures payées" },
  { key: "TOTALS", title: "Totaux du bulletin" },
  { key: "RATE_CHANGE", title: "Taux modifiés depuis le mois précédent" },
  { key: "ARITHMETIC", title: "Calcul de chaque ligne (base × taux)" },
] as const;

const ORDER: Record<FindingStatus, number> = { MISMATCH: 0, MISSING: 1, UNCONFIGURED: 2, OK: 3 };

function value(code: string, v: number | null) {
  if (v == null) return "—";
  if (code === "HOURS") return `${formatNumber(v)} h`;
  if (code.startsWith("RATE_CHANGE:")) return formatNumber(v, "auto");
  return formatEuro(v);
}

export function ScoreDial({ score, counts }: { score: number | null; counts: Record<FindingStatus, number> }) {
  const r = 42;
  const c = 2 * Math.PI * r;
  const pct = score ?? 0;
  const tone = score == null ? "text-unset" : score >= 90 ? "text-ok" : score >= 70 ? "text-missing" : "text-gap";
  return (
    <div className="flex items-center gap-5">
      <div className="relative size-28 shrink-0">
        <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={r} fill="none" strokeWidth="9" className="stroke-muted" />
          <circle
            cx="50"
            cy="50"
            r={r}
            fill="none"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct / 100)}
            className={cn("stroke-current transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none", tone)}
          />
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <span className={cn("figures text-3xl leading-none font-semibold", tone)}>{score == null ? "—" : score}</span>
          <span className="sr-only">{score == null ? "Score indisponible" : `Score de conformité : ${score} sur 100`}</span>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-5 gap-y-1 text-sm">
        {(Object.keys(STATUS_META) as FindingStatus[]).map((s) => {
          const { label, Icon, tone: t } = STATUS_META[s];
          return (
            <div key={s} className="flex items-center gap-1.5">
              <Icon className={cn("size-4", t)} aria-hidden />
              <dt>{label}</dt>
              <dd className="figures font-semibold">{counts[s]}</dd>
            </div>
          );
        })}
      </dl>
    </div>
  );
}

export function FindingsList({ findings }: { findings: FindingView[] }) {
  return (
    <div className="flex flex-col gap-6">
      {GROUPS.map((g) => {
        const rows = findings.filter((f) => groupOf(f.code) === g.key).sort((a, b) => ORDER[a.status] - ORDER[b.status]);
        if (!rows.length) return null;
        const problems = rows.filter((r) => r.status !== "OK").length;
        return (
          <section key={g.key} aria-labelledby={`g-${g.key}`}>
            <h3 id={`g-${g.key}`} className="mb-2 flex items-baseline justify-between gap-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              {g.title}
              <span className="text-xs font-normal normal-case">{problems ? `${problems} point(s) à vérifier` : "tout est conforme"}</span>
            </h3>
            <ul className="flex flex-col gap-2">
              {rows.map((f) => {
                const m = STATUS_META[f.status];
                const open = f.status !== "OK";
                return (
                  <li key={f.id}>
                    <details open={open && g.key !== "ARITHMETIC"} className={cn("group rounded-2xl border bg-card", f.status === "MISMATCH" && "border-gap/40", f.status === "MISSING" && "border-missing/40")}>
                      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                        <m.Icon className={cn("size-5 shrink-0", m.tone)} aria-hidden />
                        <span className="min-w-0 flex-1 truncate font-medium">{f.label}</span>
                        {f.status !== "UNCONFIGURED" && f.code !== "HOURS" && f.actual != null && <span className="figures hidden text-sm text-muted-foreground sm:inline">{value(f.code, f.actual)}</span>}
                        <Badge variant={m.variant}>{m.label}</Badge>
                      </summary>
                      <div className="border-t px-4 py-3 text-sm">
                        <p>{f.explanation}</p>
                        {(f.expected != null || f.actual != null) && (
                          <dl className="figures mt-2 flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
                            <div className="flex gap-2">
                              <dt>{f.code.startsWith("RATE_CHANGE:") ? "Avant" : "Attendu"}</dt>
                              <dd className="font-semibold text-foreground">{value(f.code, f.expected)}</dd>
                            </div>
                            <div className="flex gap-2">
                              <dt>{f.code.startsWith("RATE_CHANGE:") ? "Maintenant" : "Sur le bulletin"}</dt>
                              <dd className="font-semibold text-foreground">{value(f.code, f.actual)}</dd>
                            </div>
                          </dl>
                        )}
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
