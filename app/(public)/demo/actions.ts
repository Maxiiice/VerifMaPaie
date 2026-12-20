"use server";

import bcrypt from "bcryptjs";
import { signIn } from "@/auth";
import { randomToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { logError } from "@/lib/server/log";
import { rateLimit } from "@/lib/server/rate-limit";
import { clientIp } from "@/lib/server/request";
import { purgeExpiredDemos } from "@/lib/server/demo";
import { createSampleData } from "@/lib/server/sample-data";
import { flag } from "@/lib/server/settings";
import type { FormState } from "@/lib/validation/auth";

/** Crée un compte de démonstration jetable (données fictives, supprimé sous 24 h) et s'y connecte. */
export async function startDemoAction(): Promise<FormState> {
  if (!(await flag("demo"))) return { error: "Le mode démo est momentanément désactivé." };
  const ip = await clientIp();
  const limit = await rateLimit(`demo:${ip}`, 5, 60 * 60);
  if (!limit.ok) return { error: "Trop de démos lancées depuis cette connexion. Réessayez dans une heure." };
  await purgeExpiredDemos().catch(() => undefined);

  const email = `demo-${randomToken(9).toLowerCase().replace(/[^a-z0-9]/g, "")}@demo.invalid`;
  const password = randomToken(24);
  const user = await db.user.create({
    data: { email, name: "Invité démo", passwordHash: await bcrypt.hash(password, 10), isDemo: true, onboardedAt: new Date() },
  });
  try {
    await createSampleData(user.id, "INTERIM");
  } catch (e) {
    await logError({ message: `Démo : ${e instanceof Error ? e.message : String(e)}`, stack: e instanceof Error ? e.stack : null, path: "/demo" });
    await db.user.delete({ where: { id: user.id } }).catch(() => undefined);
    return { error: "La démo n'a pas pu être préparée. Réessayez dans un instant." };
  }
  await signIn("credentials", { email, password, redirectTo: "/app" });
  return { ok: true };
}
