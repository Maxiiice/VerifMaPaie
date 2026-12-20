/**
 * Utilitaires de date en heure de Paris, sans dépendance.
 * Les instants sont stockés en UTC ; tous les calculs de paie raisonnent en jours calendaires parisiens.
 * Une « clé de jour » est une chaîne "YYYY-MM-DD".
 */
export const TZ = "Europe/Paris";

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export type ParisParts = {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
};

export function parisParts(date: Date): ParisParts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter.formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour === 24 ? 0 : out.hour,
    minute: out.minute,
    second: out.second,
  };
}

const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export function dayKey(date: Date): string {
  const p = parisParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

export function parseKey(key: string): { year: number; month: number; day: number } {
  const [y, m, d] = key.split("-").map(Number);
  return { year: y, month: m, day: d };
}

export function keyFromParts(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Décalage (minutes) de Paris par rapport à UTC à un instant donné. */
function offsetMinutes(date: Date): number {
  const p = parisParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Convertit une heure locale parisienne ("YYYY-MM-DD" + "HH:MM") en instant UTC. */
export function fromParisLocal(key: string, time = "00:00"): Date {
  const { year, month, day } = parseKey(key);
  const [h, m] = time.split(":").map(Number);
  const naive = Date.UTC(year, month - 1, day, h, m);
  let guess = new Date(naive - offsetMinutes(new Date(naive)) * 60000);
  // second passage pour les changements d'heure
  guess = new Date(naive - offsetMinutes(guess) * 60000);
  return guess;
}

export function addDays(key: string, n: number): string {
  const { year, month, day } = parseKey(key);
  const d = new Date(Date.UTC(year, month - 1, day + n));
  return keyFromParts(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Jour ISO de la semaine : 1 = lundi … 7 = dimanche */
export function isoWeekday(key: string): number {
  const { year, month, day } = parseKey(key);
  const wd = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return wd === 0 ? 7 : wd;
}

/** Clé du lundi de la semaine contenant ce jour. */
export function weekStartKey(key: string): string {
  return addDays(key, 1 - isoWeekday(key));
}

export function monthKey(key: string): string {
  return key.slice(0, 7);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthRange(year: number, month: number): { from: string; to: string } {
  return { from: keyFromParts(year, month, 1), to: keyFromParts(year, month, daysInMonth(year, month)) };
}

export function compareKeys(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function timeOfDay(date: Date): string {
  const p = parisParts(date);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export function minutesToHours(min: number): number {
  return Math.round((min / 60) * 100) / 100;
}

export function formatMinutes(min: number): string {
  const sign = min < 0 ? "-" : "";
  const abs = Math.abs(Math.round(min));
  return `${sign}${Math.floor(abs / 60)} h ${pad(abs % 60)}`;
}

export function todayKey(now: Date = new Date()): string {
  return dayKey(now);
}
