import { addDays, fromParisLocal } from "./tz";

/** Une plage saisie à la main : heures « HH:MM » du jour de prise de poste. */
export type ShiftInput = { startTime: string; endTime: string; breakMinutes: number };
export type ShiftRange = { start: Date; end: Date; breakMinutes: number };
export type ShiftResult = { ok: true; ranges: ShiftRange[] } | { ok: false; index: number; message: string };

const MAX_OVERNIGHT_GAP = 8 * 3600_000;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Convertit une journée coupée en instants réels (heure de Paris).
 * Les plages sont lues dans l'ordre : une heure inférieure à la fin de la plage précédente signifie
 * qu'on est passé au lendemain (poste de nuit) si la reprise a lieu dans les 8 heures ; sinon c'est
 * un chevauchement. Chaque plage garde ses vraies heures, donc nuit, dimanche et
 * jours fériés restent calculés sur le bon créneau.
 */
export function buildShiftRanges(date: string, shifts: ShiftInput[]): ShiftResult {
  if (!shifts.length) return { ok: false, index: 0, message: "Ajoutez au moins une plage." };
  const ranges: ShiftRange[] = [];
  let day = date;
  let lastTime: string | null = null;
  for (const [index, s] of shifts.entries()) {
    if (!HHMM.test(s.startTime) || !HHMM.test(s.endTime)) return { ok: false, index, message: "Heure invalide." };
    if (s.startTime === s.endTime) return { ok: false, index, message: "Le début et la fin sont identiques." };
    const prev = ranges.at(-1);
    if (prev && lastTime !== null && s.startTime < lastTime) {
      const nextDay = fromParisLocal(addDays(day, 1), s.startTime);
      if (nextDay.getTime() - prev.end.getTime() <= MAX_OVERNIGHT_GAP) day = addDays(day, 1);
      else return { ok: false, index, message: "Cette plage chevauche la précédente." };
    }
    const start = fromParisLocal(day, s.startTime);
    if (s.endTime < s.startTime) day = addDays(day, 1);
    const end = fromParisLocal(day, s.endTime);
    lastTime = s.endTime;
    const minutes = (end.getTime() - start.getTime()) / 60000;
    const breakMinutes = Math.max(0, Math.round(Number(s.breakMinutes) || 0));
    if (breakMinutes >= minutes) return { ok: false, index, message: "La pause dépasse la durée de la plage." };
    if (prev && start < prev.end) return { ok: false, index, message: "Cette plage chevauche la précédente." };
    ranges.push({ start, end, breakMinutes });
  }
  const total = ranges.at(-1)!.end.getTime() - ranges[0].start.getTime();
  if (total > 24 * 3600_000) return { ok: false, index: shifts.length - 1, message: "La journée dépasse 24 heures." };
  return { ok: true, ranges };
}
