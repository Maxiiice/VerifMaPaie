import "server-only";
import { db } from "@/lib/db";
import { sniffMime } from "@/lib/payslip/extract";
import { todayKey } from "@/lib/time/tz";
import { MAX_UPLOAD_BYTES } from "@/lib/validation/payslip";
import { logError } from "./log";
import { analyzePayslip } from "./payslips";
import { rateLimit } from "./rate-limit";
import { putEncrypted } from "./storage";

export type UploadResult = { ok: true; id: string } | { ok: false; error: string; field?: "file" };

/** Dépôt d'un bulletin (site et application) : contrôle du fichier, stockage chiffré, lecture et contrôle. */
export async function createPayslipFromUpload(userId: string, file: FormDataEntryValue | null, contractId: string, month: string, path: string): Promise<UploadResult> {
  const limit = await rateLimit(`upload:${userId}`, 30, 3600);
  if (!limit.ok) return { ok: false, error: "Trop d'envois en peu de temps. Réessayez dans une heure." };
  if (!(file instanceof File) || file.size === 0) return { ok: false, field: "file", error: "Choisissez un fichier PDF ou une photo du bulletin." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, field: "file", error: "Le fichier dépasse 10 Mo." };
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = sniffMime(buf);
  if (!mime) return { ok: false, field: "file", error: "Format non pris en charge : PDF, PNG, JPEG ou WebP uniquement." };
  if (contractId && !(await db.contract.count({ where: { id: contractId, userId } }))) return { ok: false, error: "Contrat introuvable." };
  const hasMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

  const fileKey = await putEncrypted(buf);
  const payslip = await db.payslip.create({
    data: {
      userId,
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
    await logError({ message: `Analyse de bulletin : ${e instanceof Error ? e.message : String(e)}`, stack: e instanceof Error ? e.stack : null, path, userId });
  }
  return { ok: true, id: payslip.id };
}
