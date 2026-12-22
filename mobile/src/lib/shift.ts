import { dayKey } from '@/lib/format';
import type { Break } from '@/lib/types';

/**
 * Saisie d'un poste en heure locale : une fin plus tôt que le début tombe le lendemain (poste de nuit),
 * et chaque pause « HH:MM » est placée dans le poste (même règle que lib/time/breaks.ts sur le site).
 */
export type PauseInput = { startTime: string; endTime: string };

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_MS = 24 * 3600_000;

export function at(date: string, time: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0);
}

export type ShiftResult =
  | { ok: true; start: Date; end: Date; breaks: Break[]; breakMinutes: number }
  | { ok: false; field: 'start' | 'end' | 'pause'; index?: number; message: string };

export function buildShift(date: string, startTime: string, endTime: string, pauses: PauseInput[]): ShiftResult {
  if (!HHMM.test(startTime)) return { ok: false, field: 'start', message: 'Heure de début invalide.' };
  if (!HHMM.test(endTime)) return { ok: false, field: 'end', message: 'Heure de fin invalide.' };
  const start = at(date, startTime);
  let end = at(date, endTime);
  if (end <= start) end = new Date(end.getTime() + DAY_MS);
  if (end.getTime() - start.getTime() > DAY_MS) return { ok: false, field: 'end', message: 'Un poste ne peut pas dépasser 24 h.' };

  const place = (time: string) => {
    const same = at(date, time);
    return same < start ? new Date(same.getTime() + DAY_MS) : same;
  };
  const placed: { start: Date; end: Date; index: number }[] = [];
  for (const [index, p] of pauses.entries()) {
    if (!HHMM.test(p.startTime) || !HHMM.test(p.endTime)) return { ok: false, field: 'pause', index, message: 'Heure de pause invalide.' };
    const s = place(p.startTime);
    let e = place(p.endTime);
    if (e <= s) e = new Date(e.getTime() + DAY_MS);
    if (s < start || e > end) return { ok: false, field: 'pause', index, message: 'La pause doit être comprise entre le début et la fin du poste.' };
    placed.push({ start: s, end: e, index });
  }
  placed.sort((a, b) => a.start.getTime() - b.start.getTime());
  for (let i = 1; i < placed.length; i++) {
    if (placed[i].start < placed[i - 1].end) return { ok: false, field: 'pause', index: placed[i].index, message: 'Deux pauses se chevauchent.' };
  }
  const breakMinutes = placed.reduce((t, b) => t + Math.round((b.end.getTime() - b.start.getTime()) / 60000), 0);
  if (breakMinutes * 60000 >= end.getTime() - start.getTime()) return { ok: false, field: 'pause', message: 'Les pauses dépassent la durée du poste.' };
  return { ok: true, start, end, breaks: placed.map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString() })), breakMinutes };
}

/** Jour de rattachement d'un pointage : celui de son début. */
export const entryDay = (startIso: string) => dayKey(new Date(startIso));
