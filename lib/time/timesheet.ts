import { ENTRY_KIND_LABELS } from "@/lib/site";
import type { PeriodCounters } from "./compute";

/** Relevé d'heures — mise en forme pure (CSV). */

export type TimesheetRow = {
  date: string;
  contract: string;
  mission: string | null;
  start: string;
  end: string | null;
  breakMinutes: number;
  workedMinutes: number;
  kind: keyof typeof ENTRY_KIND_LABELS;
  note: string | null;
};

export type TimesheetTotals = { contract: string; counters: PeriodCounters };

const dec = (minutes: number) => (Math.round((minutes / 60) * 100) / 100).toFixed(2).replace(".", ",");

function cell(v: string | number | null): string {
  const s = v == null ? "" : String(v);
  // Neutralise l'injection de formules dans les tableurs
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** CSV au format français (séparateur « ; », virgule décimale, BOM pour Excel). */
export function timesheetCsv(rows: TimesheetRow[], totals: TimesheetTotals[]): string {
  const lines = [["Date", "Contrat", "Mission", "Début", "Fin", "Pause (min)", "Durée (h)", "Type", "Note"].join(";")];
  for (const r of rows) {
    lines.push([r.date, r.contract, r.mission, r.start, r.end ?? "en cours", r.breakMinutes, dec(r.workedMinutes), ENTRY_KIND_LABELS[r.kind], r.note].map(cell).join(";"));
  }
  lines.push("");
  lines.push(["Contrat", "Heures travaillées", "Heures normales", "Heures complémentaires", "Heures supplémentaires", "Nuit", "Dimanche", "Férié", "Astreinte", "Jours travaillés"].join(";"));
  for (const t of totals) {
    const c = t.counters;
    lines.push(
      [
        t.contract,
        dec(c.workedMinutes),
        dec(c.normalMinutes),
        dec(c.complementary.reduce((s, x) => s + x.minutes, 0)),
        dec(c.overtime.reduce((s, x) => s + x.minutes, 0)),
        dec(c.nightMinutes),
        dec(c.sundayMinutes),
        dec(c.holidayMinutes),
        dec(c.onCallMinutes),
        c.daysWorked,
      ]
        .map(cell)
        .join(";"),
    );
  }
  return "\ufeff" + lines.join("\r\n") + "\r\n";
}
