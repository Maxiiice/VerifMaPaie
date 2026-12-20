import Link from "next/link";
import { BarChart, type BarDatum } from "@/components/charts/bar-chart";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt, formatEuro } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { expectedForContract } from "@/lib/server/payroll";
import { dayKey, formatMinutes, fromParisLocal, todayKey } from "@/lib/time/tz";
import { cn } from "cn";

export const metadata = { title: "Historique" };

const MONTHS_SHORT = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

/** Minutes travaillées par mois (« AAAA-MM »), depuis le début du mois donné. */
async function workedPerMonth(userId: string, fromMonth: string) {
  const entries = await db.timeEntry.findMany({
    where: { userId: userId, start: { gte: fromParisLocal(`${fromMonth}-01`) } },
    select: { start: true, end: true, breakMinutes: true },
  });
  const perMonth = new Map<string, number>();
  const now = Date.now();
  for (const e of entries) {
    const k = dayKey(e.start).slice(0, 7);
    const min = Math.max(0, ((e.end?.getTime() ?? now) - e.start.getTime()) / 60_000 - e.breakMinutes);
    perMonth.set(k, (perMonth.get(k) ?? 0) + min);
  }
  return perMonth;
}

export default async function HistoryPage() {
  const user = await requireUser();
  const [ty, tm] = todayKey().split("-").map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(ty, tm - 12 + i, 1));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}` };
  });
  const perMonth = await workedPerMonth(user.id, months[0].key);
  const hours: BarDatum[] = months.map(({ y, m, key }) => {
    const min = perMonth.get(key) ?? 0;
    return { key, label: fmt.month(y, m), short: MONTHS_SHORT[m - 1], value: Math.round(min / 6) / 10, display: formatMinutes(Math.round(min)) };
  });

  const payslips = await db.payslip.findMany({
    where: { userId: user.id, periodMonth: { gte: new Date(`${months[0].key}-01T00:00:00Z`) } },
    orderBy: { periodMonth: "desc" },
    include: { contract: { include: { profiles: true } }, checks: { orderBy: { createdAt: "desc" }, take: 1, select: { score: true } } },
  });
  const rows = await Promise.all(
    payslips.map(async (p) => {
      const expected = p.contract ? (await expectedForContract(p.contract, p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1)).result : null;
      const paid = p.grossAmount?.toNumber() ?? null;
      const exp = expected && !expected.grossPartial && expected.hoursPaid > 0 ? expected.gross : null;
      return { p, paid, exp, gap: paid != null && exp != null ? Math.round((paid - exp) * 100) / 100 : null, score: p.checks[0] && p.checks[0].score >= 0 ? p.checks[0].score : null };
    }),
  );
  const totalGap = rows.reduce((s, r) => s + (r.gap != null && r.gap < 0 ? r.gap : 0), 0);

  return (
    <>
      <PageHeader eyebrow="12 derniers mois" title="Historique" description="Vos heures et vos bulletins dans la durée." />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <section className="rounded-3xl border bg-card p-5 shadow-card sm:p-6">
          <BarChart title="Heures travaillées par mois" unit="Heures" data={hours} />
        </section>

        <section aria-labelledby="ps-title" className="rounded-3xl border bg-card p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 id="ps-title" className="font-semibold">
              Bulletins : payé et attendu
            </h2>
            {totalGap < 0 && (
              <p className="text-sm">
                Manque cumulé : <strong className="figures text-gap">{formatEuro(-totalGap)}</strong> brut
              </p>
            )}
          </div>
          {rows.length === 0 ? (
            <EmptyState
              className="mt-4"
              art="chart"
              title="Pas encore de bulletin"
              description="Analysez vos bulletins pour suivre ici les écarts mois après mois."
              action={
                <Button asChild variant="marker">
                  <Link href="/app/bulletins/nouveau">Analyser un bulletin</Link>
                </Button>
              }
            />
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="text-left text-xs tracking-wider text-muted-foreground uppercase">
                    <th scope="col" className="pb-2 font-medium">Mois</th>
                    <th scope="col" className="pb-2 text-right font-medium">Brut payé</th>
                    <th scope="col" className="pb-2 text-right font-medium">Brut attendu</th>
                    <th scope="col" className="pb-2 text-right font-medium">Écart</th>
                    <th scope="col" className="pb-2 text-right font-medium">Score</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(({ p, paid, exp, gap, score }) => (
                    <tr key={p.id} className="border-t">
                      <th scope="row" className="py-2.5 text-left font-normal">
                        <Link href={`/app/bulletins/${p.id}`} className="font-medium capitalize underline-offset-4 hover:underline">
                          {fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1)}
                        </Link>
                        <span className="block text-xs text-muted-foreground">{p.contract?.label ?? "Sans contrat"}</span>
                      </th>
                      <td className="figures py-2.5 text-right">{formatEuro(paid)}</td>
                      <td className="figures py-2.5 text-right text-muted-foreground">{formatEuro(exp)}</td>
                      <td className={cn("figures py-2.5 text-right font-medium", gap != null && gap < -0.05 && "text-gap", gap != null && Math.abs(gap) <= 0.05 && "text-ok")}>
                        {gap == null ? "—" : `${gap > 0 ? "+" : gap < 0 ? "−" : ""}${formatEuro(Math.abs(gap))}`}
                      </td>
                      <td className="figures py-2.5 text-right">{score ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">« Attendu » est recalculé depuis vos pointages et votre profil ; vide si le profil est incomplet ou sans pointage.</p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
