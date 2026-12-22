/** Mise en forme à la française, sans dépendre d'Intl (variable selon les moteurs JavaScript). */

const NBSP = '\u202f';
const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const pad = (n: number) => String(n).padStart(2, '0');
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** 450 → « 7 h 30 » ; 45 → « 45 min ». */
export function duration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}${NBSP}min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}${NBSP}h${NBSP}${pad(r)}` : `${h}${NBSP}h`;
}

/** Chrono « 02:05:09 ». */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** 1234.5 → « 1 234,50 € ». */
export function money(value: number | null | undefined): string {
  if (value == null || Number.isNaN(value)) return '—';
  const [int, dec] = Math.abs(value).toFixed(2).split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${value < 0 ? '−' : ''}${grouped},${dec}${NBSP}€`;
}

/** 35 → « 35 » ; 7.5 → « 7,5 ». */
export function decimal(value: number | null | undefined, digits = 2): string {
  if (value == null) return '—';
  return String(Number(value.toFixed(digits))).replace('.', ',');
}

/** Clé de jour locale « AAAA-MM-JJ ». */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Heure locale « HH:MM » d'une date ISO. */
export function timeOf(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function parseDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** « Lundi 12 avril ». */
export function dayLabel(key: string, withYear = false): string {
  const d = parseDay(key);
  return `${cap(DAYS[d.getDay()])} ${d.getDate() === 1 ? '1er' : d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ` ${d.getFullYear()}` : ''}`;
}

/** « 2026-04 » → « Avril 2026 ». */
export function monthLabel(key: string): string {
  const [y, m] = key.split('-').map(Number);
  return `${cap(MONTHS[m - 1])} ${y}`;
}

export function monthKeyOf(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function shiftMonth(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number);
  return monthKeyOf(new Date(y, m - 1 + delta, 1));
}

/** Minutes travaillées d'un pointage (fin ou maintenant, moins les pauses). */
export function workedMinutes(e: { start: string; end: string | null; breakMinutes: number }, now = Date.now()): number {
  const end = e.end ? Date.parse(e.end) : now;
  return Math.max(0, Math.round((end - Date.parse(e.start)) / 60000) - e.breakMinutes);
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  return h < 5 ? 'Bonne nuit' : h < 18 ? 'Bonjour' : 'Bonsoir';
}
