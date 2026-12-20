import "server-only";
import { db } from "@/lib/db";
import type { ProfileParams } from "@/lib/payroll/profile-schema";
import { linesToProfile } from "@/lib/payslip/to-profile";
import { payslipTotals, toCheckLines } from "./payslips";

/**
 * Préremplissage du profil depuis un bulletin analysé (et corrigé) : les taux lus remplacent ceux du
 * profil actuel ; rien n'est enregistré tant que l'utilisateur n'a pas validé le formulaire.
 */
export async function prefillFromPayslip(userId: string, payslipId: string, base: ProfileParams): Promise<{ params: ProfileParams; effectiveFrom: string } | null> {
  const p = await db.payslip.findFirst({ where: { id: payslipId, userId }, include: { lines: true } });
  if (!p || p.lines.length === 0) return null;
  return {
    params: linesToProfile(toCheckLines(p.lines), payslipTotals(p), base),
    effectiveFrom: p.periodMonth.toISOString().slice(0, 7) + "-01",
  };
}
