import { PARAM_LABELS } from "@/lib/payroll/profile-schema";

/** Libellés des valeurs d'un profil de paie, pour la lecture côté administration. */
export const PARAM_LABEL: Record<string, string> = {
  ...PARAM_LABELS,
  monthlyHours: "Heures mensuelles",
  overtimeTiers: "Paliers d'heures supplémentaires",
  complementaryTiers: "Paliers d'heures complémentaires",
  nightWindow: "Plage de nuit",
  endOfContractPayment: "Versement IFM / précarité",
  contributions: "Cotisations",
  bonuses: "Primes",
  paidLeaveDaysPerMonth: "CP acquis par mois",
  rttDaysPerMonth: "RTT acquis par mois",
};

export function formatParamValue(v: unknown): string {
  if (Array.isArray(v)) return v.length ? `${v.length} ligne(s)` : "—";
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("start" in o && "end" in o) return `${o.start} – ${o.end}`;
    return JSON.stringify(o);
  }
  if (typeof v === "number") return v.toLocaleString("fr-FR", { maximumFractionDigits: 4 });
  if (v === "MONTHLY") return "Chaque mois";
  if (v === "AT_END") return "En fin de contrat";
  return String(v);
}
