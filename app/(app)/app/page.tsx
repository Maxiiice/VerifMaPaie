import Link from "next/link";
import { CalendarPlus, FileUp, Receipt } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { AlertsList } from "@/components/hours/alerts-list";
import { EntryList, type EntryRow } from "@/components/hours/entry-list";
import { TimerCard } from "@/components/hours/timer-card";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt, formatDuration } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { listContracts, rulesFor, toEntryInput } from "@/lib/server/hours";
import { computeAlerts } from "@/lib/time/alerts";
import { aggregate, summarizeDays } from "@/lib/time/compute";
import { holidayName } from "@/lib/time/holidays";
import { readAlertSettings } from "@/lib/time/limits";
import { addDays, dayKey, fromParisLocal, weekStartKey } from "@/lib/time/tz";
import { readBreaks } from "@/lib/time/breaks";

export const metadata = { title: "Aujourd'hui" };

export default async function TodayPage() {
  const user = await requireUser();

  const now = new Date();
  const today = dayKey(now);
  const monday = weekStartKey(today);
  const sunday = addDays(monday, 6);

  const [contracts, weekEntries] = await Promise.all([
    listContracts(user.id),
    db.timeEntry.findMany({
      where: { userId: user.id, start: { gte: fromParisLocal(addDays(monday, -1)), lt: fromParisLocal(addDays(sunday, 1)) } },
      orderBy: { start: "asc" },
      include: { contract: { select: { label: true } }, mission: { select: { label: true } } },
    }),
  ]);
  const active = contracts.filter((c) => c.status !== "ENDED");
  const missions = await db.mission.findMany({
    where: { contractId: { in: active.map((c) => c.id) }, OR: [{ endDate: null }, { endDate: { gte: fromParisLocal(today) } }] },
    select: { id: true, label: true, contractId: true },
  });

  const running = weekEntries.find((e) => e.end === null) ?? null;
  const todayRows: EntryRow[] = weekEntries
    .filter((e) => dayKey(e.start) === today || (e.end && dayKey(e.end) === today))
    .map((e) => ({
      id: e.id,
      clientId: e.clientId,
      start: e.start.toISOString(),
      end: e.end?.toISOString() ?? null,
      breakMinutes: e.breakMinutes,
      breaks: readBreaks(e.breaks)?.map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString() })) ?? null,
      kind: e.kind,
      note: e.note,
      contractLabel: e.contract.label,
      missionLabel: e.mission?.label ?? null,
    }));

  let weekWorked = 0;
  let weekOvertime = 0;
  let weekTarget = 0;
  for (const c of active) {
    const rules = rulesFor(c, c.params);
    const counters = aggregate(summarizeDays(weekEntries.filter((e) => e.contractId === c.id).map(toEntryInput), rules, now), rules, monday, sunday);
    weekWorked += counters.workedMinutes;
    weekOvertime += counters.overtime.reduce((s, o) => s + o.minutes, 0) + counters.complementary.reduce((s, o) => s + o.minutes, 0);
    weekTarget += Number(c.weeklyHours) * 60;
  }
  const alerts = computeAlerts(weekEntries.map(toEntryInput), readAlertSettings(user.alertSettings), now).filter((a) => a.date >= monday);
  const holiday = holidayName(today);
  const pct = weekTarget ? Math.min(100, Math.round((weekWorked / weekTarget) * 100)) : 0;

  return (
    <>
      <PageHeader
        eyebrow={fmt.dateLong(now)}
        title={
          <>
            Bonjour{user.name ? ` ${user.name}` : ""}.{holiday && <span className="mt-1 block text-lg font-normal text-muted-foreground">Aujourd&apos;hui : {holiday} (férié)</span>}
          </>
        }
      />

      {!user.onboardedAt && !user.isDemo && active.length > 0 && (
        <Link href="/app/bienvenue?etape=2" className="mb-6 flex items-center justify-between gap-3 rounded-2xl border bg-marker/40 px-4 py-3 text-sm font-medium">
          Terminez la prise en main : vos taux, puis le pointage.
          <span aria-hidden>→</span>
        </Link>
      )}

      {active.length === 0 ? (
        <EmptyState
          art="folder"
          title="Commençons par votre contrat"
          description="Indiquez votre employeur ou votre agence et votre durée hebdomadaire : c'est tout ce qu'il faut pour pointer."
          action={
            <Button asChild size="lg">
              <Link href={user.onboardedAt ? "/app/contrats/nouveau" : "/app/bienvenue"}>Créer mon contrat</Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
          <div className="space-y-6">
            <TimerCard
              contracts={active.map((c) => ({ id: c.id, label: c.label, missions: missions.filter((m) => m.contractId === c.id) }))}
              running={
                running
                  ? {
                      clientId: running.clientId,
                      start: running.start.toISOString(),
                      contractId: running.contractId,
                      missionId: running.missionId,
                      kind: running.kind,
                      breakMinutes: running.breakMinutes,
                      breaks: readBreaks(running.breaks)?.map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString() })),
                    }
                  : null
              }
            />
            <div className="grid grid-cols-3 gap-2">
              <Button asChild variant="outline" className="h-auto flex-col gap-1.5 py-3 text-xs">
                <Link href="/app/heures/nouveau">
                  <CalendarPlus aria-hidden className="size-5" /> Saisie manuelle
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-auto flex-col gap-1.5 py-3 text-xs">
                <Link href="/app/heures/frais">
                  <Receipt aria-hidden className="size-5" /> Frais
                </Link>
              </Button>
              <Button asChild variant="outline" className="h-auto flex-col gap-1.5 py-3 text-xs">
                <Link href="/app/bulletins/nouveau">
                  <FileUp aria-hidden className="size-5" /> Bulletin
                </Link>
              </Button>
            </div>
          </div>

          <div className="space-y-6">
            <section aria-labelledby="week-title" className="rounded-3xl border bg-card p-5 shadow-card">
              <div className="flex items-baseline justify-between">
                <h2 id="week-title" className="text-lg font-semibold">
                  Cette semaine
                </h2>
                <Link href="/app/heures" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
                  Détail
                </Link>
              </div>
              <p className="figures mt-3 text-4xl font-semibold">{formatDuration(weekWorked)}</p>
              <div
                className="mt-3 h-2.5 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Progression par rapport à la durée contractuelle"
              >
                <div className="h-full rounded-full bg-foreground transition-[width] duration-700" style={{ width: `${pct}%` }} />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                sur {formatDuration(weekTarget)} prévues
                {weekOvertime > 0 && (
                  <>
                    {" · "}
                    <span className="marker font-medium text-foreground">{formatDuration(weekOvertime)} en plus</span>
                  </>
                )}
              </p>
            </section>

            <AlertsList alerts={alerts} />

            <section aria-labelledby="today-title" className="space-y-3">
              <h2 id="today-title" className="text-lg font-semibold">
                Pointages du jour
              </h2>
              <EntryList
                entries={todayRows}
                empty={<p className="rounded-3xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">Rien pour l&apos;instant aujourd&apos;hui.</p>}
              />
            </section>
          </div>
        </div>
      )}
    </>
  );
}
