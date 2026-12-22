"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { createPayslipFromUpload } from "@/lib/server/payslip-upload";
import { runCheck } from "@/lib/server/payslips";
import { removeStored } from "@/lib/server/storage";
import { correctionSchema, toleranceSchema } from "@/lib/validation/payslip";
import type { FormState } from "@/lib/validation/auth";

export async function uploadPayslipAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const r = await createPayslipFromUpload(user.id, formData.get("file"), String(formData.get("contractId") ?? ""), String(formData.get("month") ?? ""), "/app/bulletins/nouveau");
  if (!r.ok) return r.field ? { fieldErrors: { [r.field]: [r.error] } } : { error: r.error };
  revalidatePath("/app/bulletins");
  redirect(`/app/bulletins/${r.id}`);
}

export type CorrectionResult = { ok: boolean; message: string; issues?: string[] };

export async function saveCorrectionsAction(raw: unknown): Promise<CorrectionResult> {
  const user = await requireUser();
  const parsed = correctionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Certaines valeurs sont invalides.", issues: parsed.error.issues.slice(0, 8).map((i) => `${i.path.join(".")} : ${i.message}`) };
  const d = parsed.data;
  const payslip = await db.payslip.findFirst({ where: { id: d.id, userId: user.id }, select: { id: true, parseMethod: true } });
  if (!payslip) return { ok: false, message: "Bulletin introuvable." };
  if (d.contractId && !(await db.contract.count({ where: { id: d.contractId, userId: user.id } }))) return { ok: false, message: "Contrat introuvable." };

  await db.$transaction([
    db.payslipLine.deleteMany({ where: { payslipId: d.id } }),
    db.payslipLine.createMany({ data: d.lines.map((l, i) => ({ ...l, payslipId: d.id, position: i })) }),
    db.payslip.update({
      where: { id: d.id },
      data: {
        contractId: d.contractId,
        periodMonth: new Date(`${d.month}-01T00:00:00Z`),
        grossAmount: d.totals.gross,
        netBeforeTax: d.totals.netBeforeTax,
        withholding: d.totals.withholding,
        netPaid: d.totals.netPaid,
        hoursPaid: d.totals.hoursPaid,
        parseStatus: "PARSED",
        parseError: null,
        parseMethod: payslip.parseMethod ?? "MANUAL",
        reviewedAt: new Date(),
      },
    }),
  ]);
  await runCheck(d.id);
  revalidatePath("/app/bulletins");
  revalidatePath(`/app/bulletins/${d.id}`);
  return { ok: true, message: "Corrections enregistrées, contrôle relancé." };
}

export async function setToleranceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = toleranceSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const owned = await db.payslip.count({ where: { id: parsed.data.id, userId: user.id } });
  if (!owned) return { error: "Bulletin introuvable." };
  await db.user.update({ where: { id: user.id }, data: { toleranceCents: Math.round(parsed.data.tolerance * 100) } });
  await runCheck(parsed.data.id);
  revalidatePath(`/app/bulletins/${parsed.data.id}`);
  return { ok: true, message: "Tolérance enregistrée, contrôle relancé." };
}

export async function recheckAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!(await db.payslip.count({ where: { id, userId: user.id } }))) return;
  await runCheck(id);
  revalidatePath(`/app/bulletins/${id}`);
}

export async function deletePayslipAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const p = await db.payslip.findFirst({ where: { id, userId: user.id }, select: { id: true, fileKey: true } });
  if (p) {
    await db.payslip.delete({ where: { id: p.id } });
    await removeStored(p.fileKey);
  }
  revalidatePath("/app/bulletins");
  redirect("/app/bulletins");
}
