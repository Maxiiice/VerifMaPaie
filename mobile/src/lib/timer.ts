import { syncOps } from '@/lib/api';
import { getJson, KEYS, setJson } from '@/lib/storage';
import type { Entry } from '@/lib/types';

/**
 * Chrono de pointage. Le pointage est ouvert sur le serveur dès « Je commence » (fin vide).
 * La pause non payée en cours n'existe que sur l'appareil ; à la reprise, elle est ajoutée au pointage
 * avec ses vraies heures (retirée exactement de la nuit, du dimanche…), comme sur le site.
 */
export type LocalPause = { clientId: string; since: string };

export const readPause = () => getJson<LocalPause>(KEYS.pause);
export const writePause = (p: LocalPause | null) => setJson(KEYS.pause, p);

function op(e: Pick<Entry, 'clientId' | 'contractId' | 'missionId' | 'kind' | 'note' | 'start'>, end: string | null, breakMinutes: number, breaks: Entry['breaks']) {
  return {
    type: 'upsertEntry',
    clientId: e.clientId,
    contractId: e.contractId,
    missionId: e.missionId,
    start: e.start,
    end,
    breakMinutes: Math.min(720, breakMinutes),
    breaks,
    kind: e.kind,
    note: e.note,
    source: 'TIMER',
  };
}

export async function startTimer(clientId: string, contractId: string, missionId: string | null) {
  await syncOps([op({ clientId, contractId, missionId, kind: 'NORMAL', note: null, start: new Date().toISOString() }, null, 0, [])]);
}

const minutesBetween = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60000));

export async function resumeTimer(running: Entry, pause: LocalPause) {
  const now = new Date().toISOString();
  const minutes = minutesBetween(pause.since, now);
  const breaks = minutes > 0 ? [...running.breaks, { start: pause.since, end: now }] : running.breaks;
  await syncOps([op(running, null, running.breakMinutes + minutes, breaks)]);
  await writePause(null);
  return minutes;
}

/** Fin de journée ; pendant une pause, le poste se termine au début de la pause. */
export async function stopTimer(running: Entry, pause: LocalPause | null) {
  const end = pause && pause.clientId === running.clientId ? pause.since : new Date().toISOString();
  const span = minutesBetween(running.start, end);
  // Une fin juste après le début : la pause ne peut pas dépasser la durée du poste
  const breakMinutes = Math.min(running.breakMinutes, Math.max(0, span - 1));
  const breaks = running.breaks.filter((b) => Date.parse(b.end) <= Date.parse(end));
  await syncOps([op(running, Date.parse(end) > Date.parse(running.start) ? end : new Date(Date.parse(running.start) + 60000).toISOString(), breakMinutes, breaks)]);
  await writePause(null);
}
