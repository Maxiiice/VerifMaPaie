import { Stamp } from "@/components/brand/stamp";
import { cn } from "cn";

/**
 * Illustration de l'accroche : un bulletin annoté, en HTML/CSS (aucune image → LCP texte).
 * Les montants sont fictifs et servent uniquement d'exemple visuel.
 */
const rows = [
  { label: "Heures normales", base: "151,67", rate: "12,40", amount: "1 880,71", status: "ok" },
  { label: "Heures supp. tranche 1", base: "8,00", rate: "15,50", amount: "111,60", status: "gap", note: "attendu 124,00 €" },
  { label: "Majoration de nuit", base: "12,00", rate: "—", amount: "—", status: "missing", note: "ligne absente" },
  { label: "Indemnité de panier", base: "18", rate: "—", amount: "—", status: "unset", note: "non paramétré" },
] as const;

const dot = {
  ok: "bg-ok",
  gap: "bg-gap",
  missing: "bg-missing",
  unset: "bg-unset",
} as const;

export function AnnotatedPayslip({ className }: { className?: string }) {
  return (
    <figure
      className={cn("relative mx-auto w-full max-w-md rotate-[1.2deg] rounded-3xl border bg-card p-5 shadow-float sm:p-6", className)}
      aria-label="Exemple de bulletin annoté par VérifMaPaie"
    >
      <div className="flex items-start justify-between border-b border-dashed pb-4">
        <div>
          <p className="text-xs tracking-[0.2em] text-muted-foreground uppercase">Bulletin de paie</p>
          <p className="font-display text-lg font-semibold">Mars · Mission entrepôt</p>
        </div>
        <Stamp tone="gap" className="mt-1">2 écarts</Stamp>
      </div>
      <table className="mt-3 w-full text-sm">
        <caption className="sr-only">Lignes du bulletin et statut du contrôle</caption>
        <thead>
          <tr className="text-left text-[0.7rem] tracking-wider text-muted-foreground uppercase">
            <th scope="col" className="py-2 font-medium">Libellé</th>
            <th scope="col" className="py-2 text-right font-medium">Base</th>
            <th scope="col" className="py-2 text-right font-medium">Montant</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className="border-t align-top">
              <td className="py-2.5 pr-2">
                <span className="flex items-center gap-2">
                  <span className={cn("size-2 shrink-0 rounded-full", dot[r.status])} aria-hidden />
                  <span className={r.status === "gap" ? "marker" : undefined}>{r.label}</span>
                </span>
                {"note" in r && <span className="mt-0.5 block pl-4 text-xs text-muted-foreground">{r.note}</span>}
              </td>
              <td className="figures py-2.5 text-right">{r.base}</td>
              <td className="figures py-2.5 text-right font-medium">{r.amount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <figcaption className="mt-4 flex items-center justify-between rounded-2xl bg-muted px-4 py-3 text-sm">
        <span className="text-muted-foreground">Score de conformité</span>
        <span className="figures text-xl font-semibold">72/100</span>
      </figcaption>
    </figure>
  );
}
