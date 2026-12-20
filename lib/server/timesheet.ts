import "server-only";
import { dayKey, timeOfDay } from "@/lib/time/tz";
import type { TimesheetRow, TimesheetTotals } from "@/lib/time/timesheet";
import { getMonthData } from "./hours";

export async function getTimesheet(userId: string, year: number, month: number) {
  const data = await getMonthData(userId, year, month);
  const labels = new Map(data.contracts.map((c) => [c.id, c.label]));
  const now = Date.now();
  const rows: TimesheetRow[] = data.entries
    .filter((e) => {
      const k = dayKey(e.start);
      return k >= data.from && k <= data.to;
    })
    .map((e) => ({
      date: dayKey(e.start),
      contract: labels.get(e.contractId) ?? "—",
      mission: e.mission?.label ?? null,
      start: timeOfDay(e.start),
      end: e.end ? timeOfDay(e.end) : null,
      breakMinutes: e.breakMinutes,
      workedMinutes: Math.max(0, ((e.end?.getTime() ?? now) - e.start.getTime()) / 60_000 - e.breakMinutes),
      kind: e.kind,
      note: e.note,
    }));
  const totals: TimesheetTotals[] = data.perContract.map((c) => ({ contract: c.contract.label, counters: c.counters }));
  return { rows, totals, from: data.from, to: data.to };
}
