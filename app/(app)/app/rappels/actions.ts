"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import type { FormState } from "@/lib/validation/auth";

const schema = z.object({ reminderTime: z.union([z.literal(""), z.string().regex(/^([01]\d|2[0-3]):(00|15|30|45)$/)]) });

export async function setReminderTimeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Heure invalide." };
  await db.user.update({ where: { id: user.id }, data: { reminderTime: parsed.data.reminderTime || null } });
  revalidatePath("/app/rappels");
  return { ok: true, message: parsed.data.reminderTime ? `Rappel programmé chaque jour à ${parsed.data.reminderTime}.` : "Rappel désactivé." };
}
