import { BarChart, type BarDatum } from "@/components/charts/bar-chart";
import { AdminHeader, Stat } from "@/components/admin/stat";
import { db } from "@/lib/db";
import { fmt, formatPercent } from "@/lib/format";
import { requireAdmin } from "@/lib/server/dal";
import { todayKey } from "@/lib/time/tz";

export const metadata = { title: "Tableau de bord" };

const FINDING_FAMILIES: Record<string, string> = {
  ARITH: "Calcul de ligne (base × taux)",
  SUM_GROSS: "Somme ≠ brut",
  SUM_NET: "Brut − cotisations ≠ net",
  SUM_NET_PAID: "Net payé incohérent",
  HOURS: "Heures payées ≠ pointées",
  RATE_CHANGE: "Taux modifié",
  "EXPECTED:BASE_HOURS": "Heures normales",
  "EXPECTED:BASE_SALARY": "Salaire de base",
  "EXPECTED:OVERTIME": "Heures supplémentaires",
  "EXPECTED:COMPLEMENTARY": "Heures complémentaires",
  "EXPECTED:IFM": "IFM",
  "EXPECTED:ICCP": "ICCP",
  "EXPECTED:PRECARITY": "Précarité",
  "EXPECTED:CONTRIB": "Cotisations",
  "EXPECTED:PAS": "Prélèvement à la source",
  "EXPECTED:BONUS": "Primes",
  "EXPECTED:NIGHT_PREMIUM": "Majoration de nuit",
  "EXPECTED:SUNDAY_PREMIUM": "Majoration du dimanche",
  "EXPECTED:HOLIDAY_PREMIUM": "Majoration jour férié",
  "EXPECTED:ON_CALL": "Astreinte",
  "EXPECTED:MEAL_ALLOWANCE": "Paniers",
  "EXPECTED:KM_ALLOWANCE": "Indemnités km",
};

function family(code: string): string {
  if (code.startsWith("EXPECTED:")) {
    return `EXPECTED:${code.slice(9).replace(/_T\d+$/, "").split(":")[0]}`;
  }
  return code.split(":")[0];
}

const REAL = { isDemo: false, role: "USER" } as const;

async function metrics() {
  const now = Date.now();
  const day = (n: number) => new Date(`${todayKey()}T00:00:00Z`).getTime() - n * 86_400_000;
  const active = async (n: number) => (await db.activityDay.groupBy({ by: ["userId"], where: { day: { gte: new Date(day(n)) }, user: REAL } })).length;
  const [users, newWeek, d, w, m, payslips, failed, review, withIssues, findingCodes, signups, slips] = await Promise.all([
    db.user.count({ where: { isDemo: false, role: "USER" } }),
    db.user.count({ where: { isDemo: false, role: "USER", createdAt: { gte: new Date(now - 7 * 86_400_000) } } }),
    active(0),
    active(6),
    active(29),
    db.payslip.count({ where: { user: REAL } }),
    db.payslip.count({ where: { parseStatus: "FAILED", user: REAL } }),
    db.payslip.count({ where: { parseStatus: "NEEDS_REVIEW", user: REAL } }),
    db.payslip.count({ where: { user: REAL, checks: { some: { findings: { some: { status: { in: ["MISMATCH", "MISSING"] } } } } } } }),
    db.checkFinding.groupBy({ by: ["code"], where: { status: { in: ["MISMATCH", "MISSING"] }, check: { payslip: { user: REAL } } }, _count: { _all: true } }),
    db.user.findMany({ where: { isDemo: false, role: "USER", createdAt: { gte: new Date(now - 12 * 7 * 86_400_000) } }, select: { createdAt: true } }),
    db.payslip.findMany({ where: { user: REAL, createdAt: { gte: new Date(now - 366 * 86_400_000) } }, select: { createdAt: true } }),
  ]);
  const families = new Map<string, number>();
  for (const f of findingCodes) families.set(family(f.code), (families.get(family(f.code)) ?? 0) + f._count._all);
  const topFindings = [...families.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);

  const weeks: BarDatum[] = Array.from({ length: 12 }, (_, i) => {
    const end = now - (11 - i) * 7 * 86_400_000;
    const start = end - 7 * 86_400_000;
    const n = signups.filter((s) => s.createdAt.getTime() > start && s.createdAt.getTime() <= end).length;
    const label = `semaine du ${new Date(start + 86_400_000).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" })}`;
    return { key: String(i), label, short: new Date(start + 86_400_000).toLocaleDateString("fr-FR", { day: "numeric", month: "numeric", timeZone: "Europe/Paris" }), value: n, display: `${n} inscription(s)` };
  });
  const [ty, tm] = todayKey().split("-").map(Number);
  const months: BarDatum[] = Array.from({ length: 12 }, (_, i) => {
    const dt = new Date(Date.UTC(ty, tm - 12 + i, 1));
    const y = dt.getUTCFullYear();
    const mo = dt.getUTCMonth();
    const n = slips.filter((s) => s.createdAt.getUTCFullYear() === y && s.createdAt.getUTCMonth() === mo).length;
    return { key: `${y}-${mo}`, label: fmt.month(y, mo + 1), short: dt.toLocaleDateString("fr-FR", { month: "short", timeZone: "UTC" }), value: n, display: `${n} bulletin(s)` };
  });
  return { users, newWeek, d, w, m, payslips, failed, review, withIssues, topFindings, weeks, months };
}

export default async function AdminDashboard() {
  await requireAdmin();
  const k = await metrics();
  const maxFinding = Math.max(1, ...k.topFindings.map(([, n]) => n));
  return (
    <>
      <AdminHeader title="Tableau de bord" description="Indicateurs agrégés, sans donnée personnelle. Comptes de démonstration et administrateurs exclus." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Inscrits" value={k.users.toLocaleString("fr-FR")} hint={`+${k.newWeek} sur 7 jours`} />
        <Stat label="Actifs aujourd'hui" value={k.d} hint={`${k.w} sur 7 j · ${k.m} sur 30 j`} />
        <Stat label="Bulletins analysés" value={k.payslips.toLocaleString("fr-FR")} hint={`${k.failed} illisible(s) · ${k.review} à relire`} />
        <Stat label="Bulletins avec écart" value={formatPercent(k.payslips ? Math.round((k.withIssues / k.payslips) * 1000) / 10 : 0)} hint={`${k.withIssues} bulletin(s) avec au moins un écart ou un manque`} />
      </div>
      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
        <section className="rounded-3xl border bg-card p-5 shadow-card">
          <BarChart title="Inscriptions par semaine" unit="Inscriptions" data={k.weeks} />
        </section>
        <section className="rounded-3xl border bg-card p-5 shadow-card">
          <BarChart title="Bulletins déposés par mois" unit="Bulletins" data={k.months} />
        </section>
      </div>
      <section aria-labelledby="top-findings" className="mt-6 rounded-3xl border bg-card p-5 shadow-card">
        <h2 id="top-findings" className="font-semibold">
          Types d&apos;erreurs les plus fréquents
        </h2>
        {k.topFindings.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Aucun écart détecté pour l&apos;instant.</p>
        ) : (
          <ol className="mt-4 grid gap-2.5">
            {k.topFindings.map(([fam, n]) => (
              <li key={fam} className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_3rem] items-center gap-3 text-sm">
                <span className="truncate">{FINDING_FAMILIES[fam] ?? fam}</span>
                <span className="h-3 rounded-r-[4px] bg-foreground/75" style={{ width: `${(n / maxFinding) * 100}%` }} aria-hidden />
                <span className="figures text-right">{n}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
