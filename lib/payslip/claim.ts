import { round2 } from "@/lib/payroll/engine";
import type { FindingStatus } from "./check";

/** Éléments d'un courrier de réclamation — fonction pure. */

export type ClaimFinding = { code: string; status: FindingStatus; label: string; expected: number | null; actual: number | null; explanation: string };
export type ClaimItem = { label: string; explanation: string; loss: number | null };

const isDeduction = (code: string) => code.startsWith("EXPECTED:CONTRIB:") || code === "EXPECTED:PAS";

/**
 * Retient les écarts et lignes manquantes utiles à une réclamation (comparaison avec la paie attendue
 * et heures). Le manque à gagner n'est chiffré que pour les lignes de paie attendues.
 */
export function claimItems(findings: ClaimFinding[]): { items: ClaimItem[]; total: number } {
  const items: ClaimItem[] = [];
  let total = 0;
  for (const f of findings) {
    if (f.status !== "MISMATCH" && f.status !== "MISSING") continue;
    if (f.code === "HOURS") {
      if (f.actual != null && f.expected != null && f.actual >= f.expected) continue;
      items.push({ label: f.label, explanation: f.explanation, loss: null });
      continue;
    }
    if (!f.code.startsWith("EXPECTED:") || f.expected == null) continue;
    const actual = f.actual ?? 0;
    const loss = round2(isDeduction(f.code) ? actual - f.expected : f.expected - actual);
    if (loss <= 0) continue;
    items.push({ label: f.label, explanation: f.explanation, loss });
    total += loss;
  }
  return { items, total: round2(total) };
}
