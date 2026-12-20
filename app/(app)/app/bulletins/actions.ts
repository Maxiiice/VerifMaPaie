"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { sniffMime } from "@/lib/payslip/extract";
import { requireUser } from "@/lib/server/dal";
import { logError } from "@/lib/server/log";
import { analyzePayslip, runCheck } from "@/lib/server/payslips";
import { rateLimit } from "@/lib/server/rate-limit";
import { putEncrypted, removeStored } from "@/lib/server/storage";
import { todayKey } from "@/lib/time/tz";
import { correctionSchema, MAX_UPLOAD_BYTES, toleranceSchema } from "@/lib/validation/payslip";
import type { FormState } from "@/lib/validation/auth";

export async function uploadPayslipAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const limit = await rateLimit(`upload:${user.id}`, 30, 3600);
  if (!limit.ok) return { error: "Trop d'envois en peu de temps. Réessayez dans une heure." };

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { fieldErrors: { file: ["Choisissez un fichier PDF ou une photo du bulletin."] } };
  if (file.size > MAX_UPLOAD_BYTES) return { fieldErrors: { file: ["Le fichier dépasse 10 Mo."] } };
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime) return { fieldErrors: { file: ["Format non pris en charge : PDF, PNG, JPEG ou WebP uniquement."] } };

  const contractId = String(formData.get("contractId") ?? "");
  if (contractId && !(await db.contract.count({ where: { id: contractId, userId: user.id } }))) return { error: "Contrat introuvable." };
  const month = String(formData.get("month") ?? "");
  const hasMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

  const fileKey = await putEncrypted(buf);
  const payslip = await db.payslip.create({
    data: {
      userId: user.id,
      contractId: contractId || null,
      periodMonth: new Date(`${hasMonth ? month : todayKey().slice(0, 7)}-01T00:00:00Z`),
      fileKey,
      fileName: file.name.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 200) || "bulletin",
      mimeType: mime,
      fileSize: file.size,
    },
  });
  try {
    await analyzePayslip(payslip.id, hasMonth);
  } catch (e) {
    await logError({ message: `Analyse de bulletin : ${e instanceof Error ? e.message : String(e)}`, stack: e instanceof Error ? e.stack : null, path: "/app/bulletins/nouveau", userId: user.id });
  }
  revalidatePath("/app/bulletins");
  redirect(`/app/bulletins/${payslip.id}`);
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
