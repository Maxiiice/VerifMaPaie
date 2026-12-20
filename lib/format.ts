const eur = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const num2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numAuto = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 4 });

export function formatEuro(v: number | null | undefined): string {
  return v == null || Number.isNaN(v) ? "—" : eur.format(v);
}

export function formatNumber(v: number | null | undefined, digits: "2" | "auto" = "2"): string {
  if (v == null || Number.isNaN(v)) return "—";
  return digits === "2" ? num2.format(v) : numAuto.format(v);
}

export function formatPercent(v: number | null | undefined): string {
  return v == null ? "—" : `${numAuto.format(v)} %`;
}

/** 452 → "7 h 32" */
export function formatDuration(minutes: number): string {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r ? `${h} h ${String(r).padStart(2, "0")}` : `${h} h`;
}

/** 452 → 7,53 (heures décimales comme sur un bulletin) */
export function minutesToDecimalHours(minutes: number): number {
  return Math.round((minutes / 60) * 100) / 100;
}

const dateLong = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
const dateShort = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Paris" });
const monthLong = new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" });
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export const fmt = {
  dateLong: (d: Date) => dateLong.format(d),
  dateShort: (d: Date) => dateShort.format(d),
  time: (d: Date) => time.format(d),
  /** "2026-03" → "mars 2026" */
  month: (year: number, month: number) => monthLong.format(new Date(Date.UTC(year, month - 1, 15))),
  /** clé "YYYY-MM-DD" → "lundi 2 mars" */
  dayKey: (key: string) => dateLong.format(new Date(`${key}T12:00:00Z`)),
};
