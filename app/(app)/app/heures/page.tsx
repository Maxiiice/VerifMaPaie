import Link from "next/link";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AlertsList } from "@/components/hours/alerts-list";
import { CountersPanel } from "@/components/hours/counters-panel";
import { EntryList, type EntryRow } from "@/components/hours/entry-list";
import { MonthCalendar, monthParam } from "@/components/hours/month-calendar";
import { WeekActions } from "@/components/hours/week-actions";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { getMonthData } from "@/lib/server/hours";
import { holidayName } from "@/lib/time/holidays";
import { dayKey, todayKey, weekStartKey } from "@/lib/time/tz";
import { readBreaks } from "@/lib/time/breaks";

export const metadata = { title: "Heures" };

function parseMonth(v: unknown): { year: number; month: number } | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}$/.test(v)) return null;
  const [y, m] = v.split("-").map(Number);
  return m >= 1 && m <= 12 ? { year: y, month: m } : null;
}

export default async function HoursPage({ searchParams }: PageProps<"/app/heures">) {
  const user = await requireUser();
  const sp = await searchParams;
  const today = todayKey();
  const jour = typeof sp.jour === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.jour) ? sp.jour : null;
  const ym = parseMonth(sp.mois) ?? (jour ? parseMonth(jour.slice(0, 7)) : null) ?? parseMonth(today.slice(0, 7))!;
  const selected = jour ?? (today.startsWith(monthParam(ym.year, ym.month)) ? today : `${monthParam(ym.year, ym.month)}-01`);

  const [data, templates] = await Promise.all([
    getMonthData(user.id, ym.year, ym.month),
    db.shiftTemplate.findMany({ where: { userId: user.id }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);

  const minutesByDay = new Map<string, number>();
  for (const pc of data.perContract) for (const d of pc.days.values()) minutesByDay.set(d.date, (minutesByDay.get(d.date) ?? 0) + d.workedMinutes);
  const kindsByDay = new Map<string, Set<string>>();
  for (const e of data.entries) {
    const k = dayKey(e.start);
    if (!kindsByDay.has(k)) kindsByDay.set(k, new Set());
    kindsByDay.get(k)!.add(e.kind);
  }
  const alertDays = new Set(data.alerts.filter((a) => a.kind !== "WEEKLY_MAX").map((a) => a.date));
  const labels = new Map(data.contracts.map((c) => [c.id, c.label]));
  const dayRows: EntryRow[] = data.entries
    .filter((e) => dayKey(e.start) === selected)
    .map((e) => ({
      id: e.id,
      clientId: e.clientId,
      start: e.start.toISOString(),
      end: e.end?.toISOString() ?? null,
      breakMinutes: e.breakMinutes,
      breaks: readBreaks(e.breaks)?.map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString() })) ?? null,
      kind: e.kind,
      note: e.note,
      contractLabel: labels.get(e.contractId) ?? "",
      missionLabel: e.mission?.label ?? null,
    }));

  const hrefFor = (p: { mois?: string; jour?: string }) =>
    p.jour ? `/app/heures?jour=${p.jour}` : `/app/heures?mois=${p.mois ?? monthParam(ym.year, ym.month)}`;
  const holiday = holidayName(selected);

  return (
    <>
      <PageHeader
        eyebrow="Heures"
        title="Mon relevé"
        actions={
          <Button asChild>
            <Link href={`/app/heures/nouveau?jour=${selected}`}>
              <Plus aria-hidden /> Ajouter
            </Link>
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-6">
          <MonthCalendar
            year={ym.year}
            month={ym.month}
            selected={selected}
            minutesByDay={minutesByDay}
            alertDays={alertDays}
            kindsByDay={kindsByDay}
            hrefFor={hrefFor}
          />
          <section aria-labelledby="day-title" className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="day-title" className="text-xl font-semibold first-letter:uppercase">
                {fmt.dayKey(selected)}
                {holiday && <span className="ml-2 text-sm font-normal text-muted-foreground">· {holiday}</span>}
              </h2>
              <WeekActions weekStart={weekStartKey(selected)} templates={templates} />
            </div>
            <EntryList
              entries={dayRows}
              empty={
                <div className="rounded-3xl border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
                  Aucun pointage ce jour-là.{" "}
                  <Link href={`/app/heures/nouveau?jour=${selected}`} className="font-medium text-foreground underline decoration-marker decoration-2 underline-offset-4">
                    En ajouter un
                  </Link>
                </div>
              }
            />
          </section>
        </div>
        <div className="space-y-6">
          <AlertsList alerts={data.alerts} />
          {data.perContract.length === 0 ? (
            <p className="rounded-3xl border border-dashed p-6 text-center text-sm text-muted-foreground">Aucun contrat actif ce mois-ci.</p>
          ) : (
            data.perContract.map((pc) => <CountersPanel key={pc.contract.id} counters={pc.counters} profileHref={`/app/contrats/${pc.contract.id}/profil`} title={`${pc.contract.label} — ${fmt.month(ym.year, ym.month)}`} />)
          )}
        </div>
      </div>
    </>
  );
}
