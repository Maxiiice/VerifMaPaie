import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { fail, ok, readJson, unauthorized } from "@/lib/server/api";
import { revokeApiToken } from "@/lib/server/api-token";
import { contractView, entryView } from "@/lib/server/api-views";
import { getCurrentUser } from "@/lib/server/dal";
import { getRunningEntry } from "@/lib/server/hours";
import { rateLimit } from "@/lib/server/rate-limit";
import { removeStored } from "@/lib/server/storage";
import { fromParisLocal, todayKey } from "@/lib/time/tz";

/** Compte, contrats (avec missions), pointage en cours et pointages du jour : de quoi ouvrir l'application. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const today = todayKey();
  const [contracts, running, todayEntries, identities] = await Promise.all([
    db.contract.findMany({ where: { userId: user.id }, include: { missions: { orderBy: { startDate: "desc" } } }, orderBy: { startDate: "desc" } }),
    getRunningEntry(user.id),
    db.timeEntry.findMany({
      where: { userId: user.id, start: { gte: fromParisLocal(today) } },
      orderBy: { start: "asc" },
      include: { mission: { select: { label: true } } },
    }),
    db.oAuthIdentity.findMany({ where: { userId: user.id }, select: { provider: true } }),
  ]);
  return ok({
    user: { id: user.id, email: user.email, name: user.name, role: user.role, isDemo: user.isDemo, onboarded: !!user.onboardedAt, identities: identities.map((i) => i.provider) },
    today,
    contracts: contracts.map(contractView),
    running: running ? entryView(running) : null,
    todayEntries: todayEntries.map(entryView),
  });
}

/** Prénom ou nom affiché. */
export async function PATCH(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const input = await readJson(req, z.object({ name: z.string().trim().max(120) }));
  if (!input.ok) return input.res;
  await db.user.update({ where: { id: user.id }, data: { name: input.data.name || null } });
  return ok({ ok: true });
}

/**
 * Suppression du compte depuis l'application (exigée par l'App Store), avec le mot de passe ;
 * un compte ouvert avec Google ou Apple (sans mot de passe connu) confirme en tapant « SUPPRIMER ».
 */
export async function DELETE(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  if (user.role === "SUPER_ADMIN") return fail(403, "admin", "Un compte administrateur se supprime en ligne de commande.");
  if (!(await rateLimit(`delete:${user.id}`, 5, 15 * 60)).ok) return fail(429, "rate_limited", "Trop de tentatives. Réessayez dans un quart d'heure.");
  const input = await readJson(req, z.object({ password: z.string().max(200).default(""), confirm: z.string().max(20).optional() }));
  if (!input.ok) return input.res;
  const row = await db.user.findUniqueOrThrow({ where: { id: user.id }, select: { passwordHash: true } });
  const social = (await db.oAuthIdentity.count({ where: { userId: user.id } })) > 0;
  const confirmed = social && input.data.confirm?.trim().toUpperCase() === "SUPPRIMER";
  if (!user.isDemo && !confirmed && !(await bcrypt.compare(input.data.password, row.passwordHash))) {
    return fail(400, "password", "Mot de passe incorrect.", { fieldErrors: { password: ["Mot de passe incorrect."] } });
  }
  const files = await db.payslip.findMany({ where: { userId: user.id }, select: { fileKey: true } });
  await revokeApiToken(req.headers.get("authorization"));
  await db.user.delete({ where: { id: user.id } });
  await Promise.all(files.map((f) => removeStored(f.fileKey).catch(() => undefined)));
  return ok({ ok: true });
}
