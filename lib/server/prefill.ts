import "server-only";
import type { ProfileParams } from "@/lib/payroll/profile-schema";

/** Préremplissage du profil depuis un bulletin analysé (implémenté en phase 3). */
export async function prefillFromPayslip(_userId: string, _payslipId: string, _base: ProfileParams): Promise<{ params: ProfileParams; effectiveFrom: string } | null> {
  return null;
}
