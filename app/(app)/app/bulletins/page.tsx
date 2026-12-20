import Link from "next/link";
import { ChevronRight, Plus } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt, formatEuro } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { cn } from "cn";

export const metadata = { title: "Bulletins" };

const PARSE = {
  PENDING: { label: "En attente", v: "unset" },
  PARSED: { label: "Lu", v: "ok" },
  NEEDS_REVIEW: { label: "À relire", v: "missing" },
  FAILED: { label: "Illisible", v: "gap" },
} as const;

export default async function PayslipsPage() {
  const user = await requireUser();
  const payslips = await db.payslip.findMany({
    where: { userId: user.id },
    orderBy: [{ periodMonth: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      periodMonth: true,
      parseStatus: true,
      grossAmount: true,
      netPaid: true,
      contract: { select: { label: true } },
      checks: { orderBy: { createdAt: "desc" }, take: 1, select: { score: true, summary: true } },
    },
  });
  return (
    <>
      <PageHeader
        eyebrow="Analyse"
        title="Bulletins"
        description="Déposez un bulletin : chaque ligne est relue, recalculée et comparée à vos heures."
        actions={
          <Button asChild variant="marker">
            <Link href="/app/bulletins/nouveau">
              <Plus aria-hidden /> Analyser un bulletin
            </Link>
          </Button>
        }
      />
      {payslips.length === 0 ? (
        <EmptyState
          art="payslip"
          title="Aucun bulletin analysé"
          description="PDF ou simple photo : on lit les lignes, on vérifie les calculs et on vous dit ce qui cloche, en clair."
          action={
            <Button asChild variant="marker">
              <Link href="/app/bulletins/nouveau">Analyser mon premier bulletin</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-3">
          {payslips.map((p) => {
            const check = p.checks[0];
            const score = check && check.score >= 0 ? check.score : null;
            const s = PARSE[p.parseStatus];
            return (
              <li key={p.id}>
                <Link href={`/app/bulletins/${p.id}`} className="group flex items-center gap-4 rounded-3xl border bg-card p-4 shadow-card transition-transform duration-300 hover:-translate-y-0.5 sm:p-5">
                  <span
                    className={cn(
                      "figures grid size-14 shrink-0 place-items-center rounded-2xl text-lg font-semibold",
                      score == null ? "bg-unset-soft text-unset" : score >= 90 ? "bg-ok-soft text-ok" : score >= 70 ? "bg-missing-soft text-missing" : "bg-gap-soft text-gap",
                    )}
                    aria-label={score == null ? "Pas de score" : `Score ${score} sur 100`}
                  >
                    {score ?? "—"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold capitalize">{fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1)}</span>
                      <Badge variant={s.v}>{s.label}</Badge>
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">
                      {p.contract?.label ?? "Sans contrat"}
                      {p.grossAmount != null && ` · brut ${formatEuro(p.grossAmount.toNumber())}`}
                      {p.netPaid != null && ` · net ${formatEuro(p.netPaid.toNumber())}`}
                    </span>
                    {check && <span className="block truncate text-xs text-muted-foreground">{check.summary}</span>}
                  </span>
                  <ChevronRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
