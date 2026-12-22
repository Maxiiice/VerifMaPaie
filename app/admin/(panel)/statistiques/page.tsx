import { BarChart, type BarDatum } from "@/components/charts/bar-chart";
import { HBarList } from "@/components/admin/hbar-list";
import { AdminHeader, Stat } from "@/components/admin/stat";
import { db } from "@/lib/db";
import { PLATFORM_LABEL, type ClientPlatform } from "@/lib/client-platform";
import { formatPercent } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { requireAdmin } from "@/lib/server/dal";
import { CONTRACT_LABELS } from "@/lib/site";
import { todayKey } from "@/lib/time/tz";

export const metadata = { title: "Statistiques" };

const REAL = { isDemo: false, role: "USER" } as const;
const DAY = 86_400_000;

const SOURCE_LABEL: Record<string, string> = { TIMER: "Chrono", MANUAL: "Saisie manuelle", TEMPLATE: "Modèle de journée", DUPLICATE: "Journée dupliquée", OFFLINE_SYNC: "Hors ligne puis synchronisé", SEED: "Démo" };
const KIND_LABEL: Record<string, string> = { NORMAL: "Normale", NIGHT: "Nuit", SUNDAY: "Dimanche", HOLIDAY: "Jour férié", ON_CALL: "Astreinte" };
const METHOD_LABEL: Record<string, string> = { PDF_TEXT: "Texte du PDF", OCR: "OCR (scan, photo)", MANUAL: "Saisie manuelle" };
const STATUS_LABEL: Record<string, string> = { PENDING: "En attente", PARSED: "Lu", NEEDS_REVIEW: "À relire", FAILED: "Illisible" };

const pct = (a: number, b: number) => formatPercent(b ? Math.round((a / b) * 1000) / 10 : 0);

async function load() {
  const today = new Date(`${todayKey()}T00:00:00Z`).getTime();
  const d30 = new Date(today - 29 * DAY);
  const d60 = new Date(today - 59 * DAY);
  const [
    users,
    usersOld,
    retained,
    contractsByType,
    contractsByStatus,
    entriesBySource,
    entriesByKind,
    minutes,
    payslipsByMethod,
    payslipsByStatus,
    platforms,
    activity,
    unrecognized,
    pendingImports,
    pushSubs,
    leaves,
    expenses,
    payslipsTotal,
    usersWithPayslip,
    usersWithEntries,
  ] = await Promise.all([
    db.user.count({ where: REAL }),
    db.user.count({ where: { ...REAL, createdAt: { lt: d30 } } }),
    db.user.count({ where: { ...REAL, createdAt: { lt: d30 }, activity: { some: { day: { gte: d30 } } } } }),
    db.contract.groupBy({ by: ["type"], where: { user: REAL }, _count: { _all: true } }),
    db.contract.groupBy({ by: ["status"], where: { user: REAL }, _count: { _all: true } }),
    db.timeEntry.groupBy({ by: ["source"], where: { user: REAL, start: { gte: d30 } }, _count: { _all: true } }),
    db.timeEntry.groupBy({ by: ["kind"], where: { user: REAL, start: { gte: d30 } }, _count: { _all: true } }),
    db.$queryRaw<{ m: Prisma.Decimal | number | null }[]>`
      SELECT SUM(GREATEST(TIMESTAMPDIFF(MINUTE, e.start, e.end) - e.breakMinutes, 0)) AS m
      FROM TimeEntry e JOIN User u ON u.id = e.userId
      WHERE u.isDemo = false AND u.role = 'USER' AND e.end IS NOT NULL AND e.start >= ${d30}`,
    db.payslip.groupBy({ by: ["parseMethod"], where: { user: REAL }, _count: { _all: true } }),
    db.payslip.groupBy({ by: ["parseStatus"], where: { user: REAL }, _count: { _all: true } }),
    db.activityDay.groupBy({ by: ["client"], where: { day: { gte: d30 }, user: REAL }, _count: { _all: true } }),
    db.activityDay.groupBy({ by: ["day"], where: { day: { gte: d60 }, user: REAL }, _count: { _all: true } }),
    db.unrecognizedLabel.findMany({ where: { resolved: false }, orderBy: { occurrences: "desc" }, take: 10 }),
    db.importDoc.groupBy({ by: ["userId"], where: { user: REAL } }),
    db.pushSubscription.count({ where: { user: REAL } }),
    db.leaveEntry.count({ where: { user: REAL } }),
    db.expense.count({ where: { user: REAL } }),
    db.payslip.count({ where: { user: REAL } }),
    db.user.count({ where: { ...REAL, payslips: { some: {} } } }),
    db.user.count({ where: { ...REAL, entries: { some: {} } } }),
  ]);

  const byDay = new Map(activity.map((a) => [a.day.toISOString().slice(0, 10), a._count._all]));
  const daily: BarDatum[] = Array.from({ length: 60 }, (_, i) => {
    const d = new Date(today - (59 - i) * DAY);
    const key = d.toISOString().slice(0, 10);
    const n = byDay.get(key) ?? 0;
    return {
      key,
      label: d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }),
      short: d.toLocaleDateString("fr-FR", { day: "numeric", month: "numeric", timeZone: "UTC" }),
      value: n,
      display: `${n} utilisateur(s) actif(s)`,
    };
  });
  const sorted = <T extends { _count: { _all: number } }>(rows: T[], label: (r: T) => string) =>
    rows.map((r) => ({ label: label(r), value: r._count._all })).sort((a, b) => b.value - a.value);

  return {
    users,
    retention: pct(retained, usersOld),
    retainedHint: `${retained} sur ${usersOld} inscrit(s) depuis plus de 30 jours`,
    hours: Math.round(Number(minutes[0]?.m ?? 0) / 60),
    payslipsTotal,
    perUser: users ? (payslipsTotal / users).toLocaleString("fr-FR", { maximumFractionDigits: 1 }) : "0",
    usersWithPayslip,
    usersWithEntries,
    pendingImports: pendingImports.length,
    pushSubs,
    leaves,
    expenses,
    daily,
    contractsByType: sorted(contractsByType, (r) => CONTRACT_LABELS[r.type]),
    contractsByStatus: sorted(contractsByStatus, (r) => ({ PLANNED: "À venir", ACTIVE: "En cours", ENDED: "Terminés" })[r.status]),
    entriesBySource: sorted(entriesBySource, (r) => SOURCE_LABEL[r.source] ?? r.source),
    entriesByKind: sorted(entriesByKind, (r) => KIND_LABEL[r.kind] ?? r.kind),
    payslipsByMethod: sorted(payslipsByMethod, (r) => (r.parseMethod ? (METHOD_LABEL[r.parseMethod] ?? r.parseMethod) : "Non lu")),
    payslipsByStatus: sorted(payslipsByStatus, (r) => STATUS_LABEL[r.parseStatus] ?? r.parseStatus),
    platforms: sorted(platforms, (r) => PLATFORM_LABEL[r.client as ClientPlatform] ?? r.client),
    unrecognized: unrecognized.map((u) => ({ label: u.label, value: u.occurrences })),
  };
}

export default async function StatsPage() {
  await requireAdmin();
  const k = await load();
  return (
    <>
      <AdminHeader title="Statistiques" description="Usage détaillé, agrégé et sans donnée personnelle. Comptes de démonstration et administrateurs exclus." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Rétention à 30 jours" value={k.retention} hint={k.retainedHint} />
        <Stat label="Heures pointées (30 j)" value={k.hours.toLocaleString("fr-FR")} hint={`${k.usersWithEntries} compte(s) ont déjà pointé`} />
        <Stat label="Bulletins par compte" value={k.perUser} hint={`${k.usersWithPayslip} sur ${k.users} compte(s) en ont déposé`} />
        <Stat label="Imports en cours" value={k.pendingImports} hint="comptes avec un récapitulatif non validé" />
        <Stat label="Notifications push" value={k.pushSubs} hint="appareils abonnés" />
        <Stat label="Congés saisis" value={k.leaves.toLocaleString("fr-FR")} />
        <Stat label="Frais saisis" value={k.expenses.toLocaleString("fr-FR")} hint="paniers, km, autres" />
        <Stat label="Bulletins au total" value={k.payslipsTotal.toLocaleString("fr-FR")} />
      </div>

      <section className="mt-6 rounded-3xl border bg-card p-5 shadow-card">
        <BarChart title="Utilisateurs actifs par jour (60 jours)" unit="Utilisateurs actifs" data={k.daily} />
      </section>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
        <HBarList title="Plateformes (jours-utilisateurs, 30 j)" items={k.platforms} />
        <HBarList title="Contrats par type" items={k.contractsByType} />
        <HBarList title="Contrats par statut" items={k.contractsByStatus} />
        <HBarList title="Pointages par mode de saisie (30 j)" items={k.entriesBySource} />
        <HBarList title="Pointages par nature (30 j)" items={k.entriesByKind} />
        <HBarList title="Bulletins par méthode de lecture" items={k.payslipsByMethod} />
        <HBarList title="Bulletins par état de lecture" items={k.payslipsByStatus} />
        <HBarList title="Libellés de bulletin non reconnus" items={k.unrecognized} empty="Tous les libellés rencontrés sont reconnus." />
      </div>
    </>
  );
}
