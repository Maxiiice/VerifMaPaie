import { splitEntry, type EntryInput } from "./compute";
import { dayKey, formatMinutes, weekStartKey } from "./tz";
import type { AlertSettings } from "./limits";

export type TimeAlert = {
  kind: "DAILY_MAX" | "WEEKLY_MAX" | "DAILY_REST";
  date: string;
  message: string;
  minutes: number;
};

/**
 * Alertes de durée, tous contrats confondus (les durées maximales s'apprécient
 * sur l'ensemble des emplois). L'astreinte n'est pas du travail effectif.
 */
export function computeAlerts(entries: EntryInput[], settings: AlertSettings, now: Date = new Date()): TimeAlert[] {
  const alerts: TimeAlert[] = [];
  const worked = entries.filter((e) => e.kind !== "ON_CALL");
  const perDay = new Map<string, number>();
  const perWeek = new Map<string, number>();
  for (const e of worked) {
    for (const p of splitEntry(e, now)) {
      perDay.set(p.date, (perDay.get(p.date) ?? 0) + p.minutes);
      const w = weekStartKey(p.date);
      perWeek.set(w, (perWeek.get(w) ?? 0) + p.minutes);
    }
  }
  for (const [date, min] of [...perDay].sort()) {
    if (min > settings.maxDailyHours * 60 + 0.5) {
      alerts.push({
        kind: "DAILY_MAX",
        date,
        minutes: min,
        message: `${formatMinutes(min)} travaillées ce jour : au-delà de ${settings.maxDailyHours} h.`,
      });
    }
  }
  for (const [week, min] of [...perWeek].sort()) {
    if (min > settings.maxWeeklyHours * 60 + 0.5) {
      alerts.push({
        kind: "WEEKLY_MAX",
        date: week,
        minutes: min,
        message: `${formatMinutes(min)} sur la semaine : au-delà de ${settings.maxWeeklyHours} h.`,
      });
    }
  }
  const sorted = worked.filter((e) => e.end).sort((a, b) => a.start.getTime() - b.start.getTime());
  // Une « journée » = pointages enchaînés : même jour de début, ou qui se touchent (poste de nuit saisi en deux fois).
  let dayStart = sorted[0] ? dayKey(sorted[0].start) : "";
  let lastEnd = sorted[0]?.end?.getTime() ?? 0;
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i];
    const gap = (cur.start.getTime() - lastEnd) / 60000;
    const sameDay = dayKey(cur.start) === dayStart;
    if (gap < 1 || sameDay) {
      lastEnd = Math.max(lastEnd, cur.end!.getTime()); // même journée : pause, pas repos quotidien
      continue;
    }
    dayStart = dayKey(cur.start);
    lastEnd = cur.end!.getTime();
    if (gap < settings.minDailyRestHours * 60) {
      alerts.push({
        kind: "DAILY_REST",
        date: dayKey(cur.start),
        minutes: gap,
        message: `Repos de ${formatMinutes(gap)} seulement avant cette journée (minimum ${settings.minDailyRestHours} h).`,
      });
    }
  }
  return alerts;
}
