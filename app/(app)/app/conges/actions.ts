"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { dateKeySchema } from "@/lib/validation/entries";
import type { FormState } from "@/lib/validation/auth";

const leaveSchema = z.object({
  contractId: z.string().min(1, "Choisissez un contrat"),
  kind: z.enum(["CP", "RTT"]),
  movement: z.enum(["TAKEN", "ADJUST"]),
  date: dateKeySchema,
  days: z.coerce.number().positive("Nombre de jours positif").max(60, "60 jours maximum"),
  note: z.string().trim().max(200).optional(),
});

export async function saveLeaveAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = leaveSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  if (!(await db.contract.count({ where: { id: d.contractId, userId: user.id } }))) return { error: "Contrat introuvable." };
  await db.leaveEntry.create({
    data: {
      userId: user.id,
      contractId: d.contractId,
      kind: d.kind,
      date: new Date(`${d.date}T00:00:00Z`),
      days: d.movement === "TAKEN" ? -d.days : d.days,
      note: d.note || null,
    },
  });
  revalidatePath("/app/conges");
  return { ok: true, message: "Enregistré." };
}

export async function deleteLeaveAction(formData: FormData) {
  const user = await requireUser();
  await db.leaveEntry.deleteMany({ where: { id: String(formData.get("id") ?? ""), userId: user.id } });
  revalidatePath("/app/conges");
}
