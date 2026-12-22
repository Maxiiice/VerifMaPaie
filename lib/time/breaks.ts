import { addDays, fromParisLocal, timeOfDay } from "./tz";

/** Pause non payée avec ses heures réelles. */
export type TimedBreak = { start: Date; end: Date };
/** Pause saisie dans le formulaire : heures « HH:MM ». */
export type PauseInput = { startTime: string; endTime: string };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Lit la colonne JSON `TimeEntry.breaks` (données invalides ignorées). */
export function readBreaks(json: unknown): TimedBreak[] | null {
  if (!Array.isArray(json)) return null;
  const out: TimedBreak[] = [];
  for (const b of json) {
    const start = new Date((b as { start?: string })?.start ?? "");
    const end = new Date((b as { end?: string })?.end ?? "");
    if (!Number.isNaN(start.getTime()) && !Number.isNaN(end.getTime()) && end > start) out.push({ start, end });
  }
  return out.length ? out : null;
}

export const breakMinutesOf = (breaks: TimedBreak[] | null | undefined) =>
  (breaks ?? []).reduce((t, b) => t + Math.round((b.end.getTime() - b.start.getTime()) / 60000), 0);

/**
 * Place les pauses saisies en « HH:MM » dans le poste [start, end] : une heure plus tôt que le début
 * du poste tombe le lendemain (poste de nuit). Refuse une pause hors du poste ou qui en chevauche une autre.
 */
export function resolvePauses(start: Date, end: Date, startDate: string, pauses: PauseInput[]): { ok: true; breaks: TimedBreak[] } | { ok: false; index: number; message: string } {
  const at = (time: string) => {
    const same = fromParisLocal(startDate, time);
    return same < start ? fromParisLocal(addDays(startDate, 1), time) : same;
  };
  const breaks: TimedBreak[] = [];
  for (const [index, p] of pauses.entries()) {
    if (!HHMM.test(p.startTime) || !HHMM.test(p.endTime)) return { ok: false, index, message: "Heure de pause invalide." };
    const s = at(p.startTime);
    let e = at(p.endTime);
    if (e <= s) e = new Date(e.getTime() + 24 * 3600_000);
    if (s < start || e > end) return { ok: false, index, message: "La pause doit être comprise entre le début et la fin du poste." };
    if (e.getTime() - s.getTime() >= end.getTime() - start.getTime()) return { ok: false, index, message: "La pause dépasse la durée du poste." };
    breaks.push({ start: s, end: e });
  }
  const sorted = [...breaks].sort((a, b) => a.start.getTime() - b.start.getTime());
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i].start < sorted[i - 1].end) return { ok: false, index: breaks.indexOf(sorted[i]), message: "Deux pauses se chevauchent." };
  }
  return { ok: true, breaks: sorted };
}

/** Pauses d'un pointage, en heures « HH:MM », pour le formulaire. */
export const toPauseInputs = (breaks: TimedBreak[] | null | undefined): PauseInput[] =>
  (breaks ?? []).map((b) => ({ startTime: timeOfDay(b.start), endTime: timeOfDay(b.end) }));
