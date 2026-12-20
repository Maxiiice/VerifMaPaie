"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { profileParamsSchema } from "@/lib/payroll/profile-schema";
import { requireUser } from "@/lib/server/dal";
import { dateKeySchema } from "@/lib/validation/entries";

const payload = z.object({
  contractId: z.string().min(1),
  effectiveFrom: dateKeySchema,
  params: profileParamsSchema,
  sourcePayslipId: z.string().optional(),
});

export type SaveProfileResult = { ok: boolean; message: string; issues?: string[] };

/** Crée (ou remplace) la version du profil de paie à la date d'effet donnée. */
export async function saveProfileAction(raw: unknown): Promise<SaveProfileResult> {
  const user = await requireUser();
  const parsed = payload.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: "Certaines valeurs sont invalides.", issues: parsed.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`) };
  }
  const { contractId, effectiveFrom, params, sourcePayslipId } = parsed.data;
  const contract = await db.contract.findFirst({ where: { id: contractId, userId: user.id }, select: { id: true } });
  if (!contract) return { ok: false, message: "Contrat introuvable." };
  if (sourcePayslipId) {
    const owns = await db.payslip.count({ where: { id: sourcePayslipId, userId: user.id } });
    if (!owns) return { ok: false, message: "Bulletin introuvable." };
  }
  const date = new Date(`${effectiveFrom}T00:00:00Z`);
  await db.payProfile.upsert({
    where: { contractId_effectiveFrom: { contractId, effectiveFrom: date } },
    create: { contractId, effectiveFrom: date, params, source: sourcePayslipId ? "PAYSLIP" : "MANUAL", sourcePayslipId, validatedAt: new Date() },
    update: { params, source: sourcePayslipId ? "PAYSLIP" : "MANUAL", sourcePayslipId: sourcePayslipId ?? null, validatedAt: new Date() },
  });
  revalidatePath("/app", "layout");
  return { ok: true, message: `Profil enregistré, applicable à partir du ${effectiveFrom.split("-").reverse().join("/")}.` };
}

export async function deleteProfileVersionAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  await db.payProfile.deleteMany({ where: { id, contract: { userId: user.id } } });
  revalidatePath("/app", "layout");
}
