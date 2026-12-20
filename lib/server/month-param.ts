import { todayKey } from "@/lib/time/tz";

/** Mois « AAAA-MM » lu dans une URL, mois courant par défaut. */
export function monthParam(v: string | string[] | null | undefined): { key: string; year: number; month: number } {
  const key = typeof v === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : todayKey().slice(0, 7);
  const [year, month] = key.split("-").map(Number);
  return { key, year, month };
}
