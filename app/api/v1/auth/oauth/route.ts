import bcrypt from "bcryptjs";
import { z } from "zod";
import { randomToken } from "@/lib/crypto";
import { db } from "@/lib/db";
import { issueApiToken } from "@/lib/server/api-token";
import { clientIpOf, deviceSchema, fail, ok, readJson } from "@/lib/server/api";
import { sendTemplatedEmail } from "@/lib/server/mailer";
import { audiencesFor, verifyIdToken, type OAuthProvider } from "@/lib/server/oauth-verify";
import { rateLimit } from "@/lib/server/rate-limit";
import { flag } from "@/lib/server/settings";
import { SITE } from "@/lib/site";

const LABEL: Record<OAuthProvider, string> = { google: "Google", apple: "Apple" };

const body = z.object({
  provider: z.enum(["google", "apple"]),
  idToken: z.string().min(20).max(8000),
  /** Apple ne donne le nom qu'à la première connexion, côté application */
  name: z.string().trim().max(120).optional(),
  /** Politique de confidentialité affichée sous les boutons : exigée pour créer un compte */
  consent: z.boolean().optional(),
  device: deviceSchema,
});

/**
 * « Continuer avec Google / Apple » depuis l'application : le jeton d'identité signé par le fournisseur est vérifié,
 * puis on retrouve le compte relié, ou celui de la même adresse e-mail vérifiée, ou on en crée un.
 * Renvoie un jeton d'API, comme la connexion par mot de passe.
 */
export async function POST(req: Request) {
  if (!(await rateLimit(`oauth:${clientIpOf(req)}`, 20, 15 * 60)).ok) return fail(429, "rate_limited", "Trop de tentatives. Réessayez dans quelques minutes.");
  const input = await readJson(req, body);
  if (!input.ok) return input.res;
  const { provider, idToken, name, consent, device } = input.data;
  const label = LABEL[provider];

  const audiences = audiencesFor(provider);
  if (!audiences.length) return fail(503, "not_configured", `La connexion avec ${label} n'est pas encore activée. Utilisez votre e-mail.`);
  const v = await verifyIdToken(provider, idToken, audiences);
  if (!v.ok) {
    return v.reason === "keys"
      ? fail(503, "provider_unavailable", `${label} ne répond pas. Réessayez dans un instant.`)
      : fail(401, "invalid_token", `${label} n'a pas confirmé votre identité. Réessayez.`);
  }
  const { sub, email, emailVerified } = v.claims;

  let created = false;
  const identity = await db.oAuthIdentity.findUnique({ where: { provider_subject: { provider, subject: sub } }, include: { user: true } });
  let user = identity?.user ?? null;

  if (!user && email && emailVerified) {
    // Même adresse vérifiée par Google ou Apple : le compte existant est relié (aucun doublon)
    user = await db.user.findUnique({ where: { email } });
  }
  if (!user) {
    if (!email) return fail(400, "email_required", `${label} n'a pas partagé d'adresse e-mail. Créez votre compte avec votre e-mail.`);
    if (!emailVerified) return fail(400, "email_unverified", `Votre adresse ${label} n'est pas vérifiée. Créez votre compte avec votre e-mail.`);
    if (!(await flag("signup"))) return fail(403, "closed", "Les inscriptions sont momentanément fermées.");
    if (consent !== true) return fail(400, "consent", "Merci d'accepter la politique de confidentialité.");
    if (!(await rateLimit(`register:${clientIpOf(req)}`, 5, 60 * 60)).ok) return fail(429, "rate_limited", "Trop d'inscriptions depuis cette connexion. Réessayez plus tard.");
    // Pas de mot de passe : empreinte d'un secret jamais communiqué (« Mot de passe oublié » permet d'en choisir un)
    user = await db.user.create({ data: { email, name: name || v.claims.name || null, passwordHash: await bcrypt.hash(randomToken(32), 12) } });
    created = true;
    await sendTemplatedEmail("welcome", email, { name: user.name ?? "", appUrl: SITE.url }).catch(() => undefined);
  }

  if (user.status !== "ACTIVE") return fail(403, "suspended", "Ce compte est suspendu. Contactez le support.");
  // Les administrateurs gardent la double authentification : mot de passe + code
  if (user.role === "SUPER_ADMIN") return fail(403, "admin", "Compte administrateur : connectez-vous avec votre e-mail, votre mot de passe et votre code.");

  if (identity) await db.oAuthIdentity.update({ where: { id: identity.id }, data: { lastUsedAt: new Date() } });
  else await db.oAuthIdentity.create({ data: { userId: user.id, provider, subject: sub, email, lastUsedAt: new Date() } });
  if (!user.name && name) user = await db.user.update({ where: { id: user.id }, data: { name } });

  const token = await issueApiToken(user, device);
  return ok({ token, created, user: { id: user.id, email: user.email, name: user.name, role: user.role } }, created ? 201 : 200);
}
