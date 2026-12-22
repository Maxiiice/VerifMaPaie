"use server";

import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { signOut } from "@/auth";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { rateLimit } from "@/lib/server/rate-limit";
import { removeStored } from "@/lib/server/storage";
import { passwordSchema, type FormState } from "@/lib/validation/auth";

export async function updateNameAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  const p = z.object({ name: z.string().trim().max(120) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { fieldErrors: p.error.flatten().fieldErrors };
  await db.user.update({ where: { id: user.id }, data: { name: p.data.name || null } });
  revalidatePath("/app", "layout");
  return { ok: true, message: "Nom enregistré." };
}

const IMPERSONATING = { error: "Action réservée au titulaire du compte : impossible en mode administrateur." };

export async function changePasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.impersonatedBy) return IMPERSONATING;
  if (user.isDemo) return { error: "Indisponible en mode démo." };
  const limit = await rateLimit(`pwd:${user.id}`, 5, 15 * 60);
  if (!limit.ok) return { error: "Trop de tentatives. Réessayez dans un quart d'heure." };
  const p = z.object({ current: z.string().min(1).max(200), next: passwordSchema }).safeParse(Object.fromEntries(fd));
  if (!p.success) return { fieldErrors: p.error.flatten().fieldErrors };
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!(await bcrypt.compare(p.data.current, row.passwordHash))) return { fieldErrors: { current: ["Mot de passe actuel incorrect."] } };
  // Les autres sessions sont fermées ; celle-ci aussi : on se reconnecte avec le nouveau mot de passe.
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(p.data.next, 12), sessionVersion: { increment: 1 } } });
  await signOut({ redirectTo: "/connexion?motdepasse=1" });
  return { ok: true };
}

/** Suppression définitive du compte et de toutes ses données (droit à l'effacement). */
export async function deleteAccountAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser();
  if (user.impersonatedBy) return IMPERSONATING;
  if (user.role === "SUPER_ADMIN") return { error: "Un compte administrateur se supprime en ligne de commande." };
  const limit = await rateLimit(`delete:${user.id}`, 5, 15 * 60);
  if (!limit.ok) return { error: "Trop de tentatives. Réessayez dans un quart d'heure." };
  const p = z
    .object({ password: z.string().max(200).optional(), confirm: z.literal("SUPPRIMER", { error: "Tapez SUPPRIMER pour confirmer." }) })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return { fieldErrors: p.error.flatten().fieldErrors };
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  if (!user.isDemo && !(await bcrypt.compare(p.data.password ?? "", row.passwordHash))) return { fieldErrors: { password: ["Mot de passe incorrect."] } };
  const files = await db.payslip.findMany({ where: { userId: user.id }, select: { fileKey: true } });
  await db.user.delete({ where: { id: user.id } });
  await Promise.all(files.map((f) => removeStored(f.fileKey).catch(() => undefined)));
  await signOut({ redirectTo: "/?compte=supprime" });
  return { ok: true };
}
