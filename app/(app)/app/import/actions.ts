"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { importFile, loadProposal, type ImportedFile } from "@/lib/server/import";
import { runCheck } from "@/lib/server/payslips";
import { rateLimit } from "@/lib/server/rate-limit";
import { removeStored } from "@/lib/server/storage";
import { dateKeySchema } from "@/lib/validation/entries";
import { MAX_UPLOAD_BYTES } from "@/lib/validation/payslip";

export type ImportFileResult = { ok: true; file: ImportedFile } | { ok: false; fileName: string; error: string };

/** Un fichier par appel : le navigateur envoie les documents un à un et affiche la progression. */
export async function importFileAction(formData: FormData): Promise<ImportFileResult> {
  const user = await requireUser();
  const file = formData.get("file");
  const fileName = file instanceof File ? file.name : "document";
  if (!(file instanceof File) || file.size === 0) return { ok: false, fileName, error: "Fichier vide." };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, fileName, error: "Le fichier dépasse 10 Mo." };
  const limit = await rateLimit(`import:${user.id}`, 150, 3600);
  if (!limit.ok) return { ok: false, fileName, error: "Trop de fichiers en une heure : reprenez plus tard, les documents déjà envoyés sont gardés." };
  const r = await importFile(user.id, file.name, Buffer.from(await file.arrayBuffer()));
  if ("error" in r) return { ok: false, fileName, error: r.error };
  revalidatePath("/app/import");
  return { ok: true, file: r };
}

/** Retire un document en attente (un bulletin encore non rattaché est supprimé avec son fichier). */
export async function removeImportDocAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const doc = await db.importDoc.findFirst({ where: { id, userId: user.id }, include: { payslip: { select: { id: true, fileKey: true, contractId: true } } } });
  if (doc) {
    if (doc.payslip && !doc.payslip.contractId) {
      await db.payslip.delete({ where: { id: doc.payslip.id } });
      await removeStored(doc.payslip.fileKey).catch(() => undefined);
    } else await db.importDoc.delete({ where: { id: doc.id } });
  }
  revalidatePath("/app/import");
}

const editSchema = z.object({
  key: z.string().min(1).max(200),
  include: z.boolean(),
  type: z.enum(["INTERIM", "CDI", "CDD", "TEMPS_PARTIEL", "SAISONNIER", "APPRENTI"]),
  label: z.string().trim().min(1, "Donnez un nom au contrat").max(120),
  employerName: z.string().trim().min(1, "Employeur requis").max(160),
  clientCompany: z.string().trim().max(160).nullable(),
  startDate: dateKeySchema,
  endDate: dateKeySchema.nullable(),
  weeklyHours: z.number().min(1, "Durée hebdomadaire entre 1 et 60 h").max(60, "Durée hebdomadaire entre 1 et 60 h"),
});
const validateSchema = z.object({ contracts: z.array(editSchema).max(50) });

export type ValidateImportResult = { ok: false; message: string; issues?: string[] };

function statusFor(start: string, end: string | null): "PLANNED" | "ACTIVE" | "ENDED" {
  const today = new Date().toISOString().slice(0, 10);
  if (start > today) return "PLANNED";
  if (end && end < today) return "ENDED";
  return "ACTIVE";
}

/**
 * Validation du récapitulatif : la proposition est recalculée côté serveur ; seuls les champs du
 * contrat modifiés par l'utilisateur sont repris du navigateur. Crée contrats et profils, rattache
 * les bulletins, puis lance leurs contrôles.
 */
export async function validateImportAction(raw: unknown): Promise<ValidateImportResult> {
  const user = await requireUser();
  const parsed = validateSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: "Certaines valeurs sont invalides.", issues: [...new Set(parsed.error.issues.map((i) => i.message))].slice(0, 6) };
  const edits = new Map(parsed.data.contracts.map((c) => [c.key, c]));
  for (const e of edits.values()) if (e.endDate && e.endDate < e.startDate) return { ok: false, message: `« ${e.label} » : la fin précède le début.` };

  const proposal = await loadProposal(user.id);
  const toCheck: string[] = [];
  let created = 0;
  for (const c of proposal.contracts) {
    const e = edits.get(c.key);
    if (!e?.include) continue;
    const contract = await db.contract.create({
      data: {
        userId: user.id,
        type: e.type,
        label: e.label,
        employerName: e.employerName,
        clientCompany: e.clientCompany || null,
        startDate: new Date(`${e.startDate}T00:00:00Z`),
        endDate: e.endDate ? new Date(`${e.endDate}T00:00:00Z`) : null,
        weeklyHours: e.weeklyHours,
        status: statusFor(e.startDate, e.endDate),
      },
    });
    if (c.missions.length) {
      await db.mission.createMany({
        data: c.missions.map((m) => ({
          contractId: contract.id,
          label: m.label,
          clientCompany: m.clientCompany,
          startDate: new Date(`${m.startDate}T00:00:00Z`),
          endDate: m.endDate ? new Date(`${m.endDate}T00:00:00Z`) : null,
          note: m.contractNumber ? `Contrat de mission n° ${m.contractNumber} (import)` : null,
        })),
      });
    }
    if (c.versions.length) {
      await db.payProfile.createMany({
        data: c.versions.map((v) => ({
          contractId: contract.id,
          effectiveFrom: new Date(`${v.effectiveFrom}T00:00:00Z`),
          params: v.params,
          source: "PAYSLIP" as const,
          sourcePayslipId: v.sourcePayslipId,
          validatedAt: new Date(),
        })),
      });
    }
    await db.payslip.updateMany({ where: { id: { in: c.payslipIds }, userId: user.id }, data: { contractId: contract.id } });
    toCheck.push(...c.payslipIds);
    created++;
  }
  if (!created) return { ok: false, message: "Cochez au moins un contrat à créer." };

  // Doublons d'un même mois : supprimés (le plus récent est gardé).
  for (const d of proposal.duplicates) {
    const p = await db.payslip.findFirst({ where: { id: d.payslipId, userId: user.id, contractId: null }, select: { fileKey: true } });
    if (!p) continue;
    await db.payslip.delete({ where: { id: d.payslipId } });
    await removeStored(p.fileKey).catch(() => undefined);
  }
  await db.importDoc.deleteMany({ where: { userId: user.id } });
  await db.user.updateMany({ where: { id: user.id, onboardedAt: null }, data: { onboardedAt: new Date() } });
  for (const id of toCheck) await runCheck(id).catch(() => undefined);

  revalidatePath("/app", "layout");
  redirect("/app/contrats?import=ok");
}
