"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { sendTemplatedEmail } from "@/lib/server/mailer";
import { rateLimit } from "@/lib/server/rate-limit";
import { clientIp } from "@/lib/server/request";
import { SITE } from "@/lib/site";
import { flag } from "@/lib/server/settings";
import { emailSchema, loginSchema, passwordSchema, registerSchema, safeNext, type FormState } from "@/lib/validation/auth";
import { stopImpersonation } from "@/lib/server/impersonation";

const SIGNIN_ERRORS: Record<string, string> = {
  invalid: "E-mail ou mot de passe incorrect.",
  rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
  suspended: "Ce compte est suspendu. Contactez le support.",
  totp_required: "Saisissez le code à 6 chiffres de votre application d'authentification.",
  totp_invalid: "Code de vérification incorrect.",
  totp_setup: "La double authentification de ce compte administrateur n'est pas configurée (script CLI).",
};

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { email, password, totp, next } = parsed.data;
  try {
    await signIn("credentials", { email, password, totp: totp ?? "", redirectTo: safeNext(next) });
  } catch (err) {
    if (err instanceof AuthError) {
      const code = (err as AuthError & { code?: string }).code ?? "invalid";
      return { error: SIGNIN_ERRORS[code] ?? SIGNIN_ERRORS.invalid, message: code };
    }
    throw err; // redirection Next.js
  }
  return { ok: true };
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await flag("signup"))) return { error: "Les inscriptions sont momentanément fermées." };
  const ip = await clientIp();
  const limit = await rateLimit(`register:${ip}`, 5, 60 * 60);
  if (!limit.ok) return { error: "Trop d'inscriptions depuis cette connexion. Réessayez plus tard." };

  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { email, password, name } = parsed.data;

  const exists = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (exists) return { fieldErrors: { email: ["Un compte existe déjà avec cette adresse."] } };

  const passwordHash = await bcrypt.hash(password, 12);
  await db.user.create({ data: { email, passwordHash, name: name || null } });
  await sendTemplatedEmail("welcome", email, { name: name || "", appUrl: SITE.url }).catch(() => undefined);

  try {
    await signIn("credentials", { email, password, redirectTo: "/app/bienvenue" });
  } catch (err) {
    if (err instanceof AuthError) redirect("/connexion");
    throw err;
  }
  return { ok: true };
}

export async function logoutAction() {
  await stopImpersonation();
  await signOut({ redirectTo: "/" });
}

export async function requestResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const ip = await clientIp();
  const limit = await rateLimit(`reset:${ip}`, 5, 60 * 60);
  if (!limit.ok) return { error: "Trop de demandes. Réessayez plus tard." };
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { fieldErrors: { email: ["Adresse e-mail invalide"] } };
  const user = await db.user.findUnique({ where: { email: parsed.data } });
  if (user && user.status === "ACTIVE") {
    const token = randomToken();
    await db.passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
    });
    await sendTemplatedEmail("password_reset", user.email, {
      name: user.name ?? "",
      resetUrl: `${SITE.url}/reinitialiser/${token}`,
    }).catch(() => undefined);
  }
  // Réponse identique que le compte existe ou non (pas d'énumération)
  return { ok: true, message: "Si un compte existe, un lien de réinitialisation vient d'être envoyé." };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const pw = passwordSchema.safeParse(formData.get("password"));
  if (!pw.success) return { fieldErrors: { password: pw.error.issues.map((i) => i.message) } };
  const row = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt < new Date()) return { error: "Lien invalide ou expiré." };
  const passwordHash = await bcrypt.hash(pw.data, 12);
  await db.$transaction([
    db.user.update({ where: { id: row.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } }),
    db.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
  ]);
  redirect("/connexion?reset=1");
}
