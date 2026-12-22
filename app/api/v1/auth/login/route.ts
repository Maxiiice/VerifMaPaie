import { z } from "zod";
import { issueApiToken } from "@/lib/server/api-token";
import { clientIpOf, deviceSchema, fail, ok, readJson } from "@/lib/server/api";
import { verifyCredentials } from "@/lib/server/credentials";

const MESSAGES: Record<string, string> = {
  invalid: "E-mail ou mot de passe incorrect.",
  rate_limited: "Trop de tentatives. Réessayez dans quelques minutes.",
  suspended: "Ce compte est suspendu. Contactez le support.",
  totp_required: "Saisissez le code à 6 chiffres de votre application d'authentification.",
  totp_invalid: "Code de vérification incorrect.",
  totp_setup: "La double authentification de ce compte administrateur n'est pas configurée.",
};

const body = z.object({ email: z.string().max(191), password: z.string().max(200), totp: z.string().max(10).optional(), device: deviceSchema });

/** Connexion de l'application : renvoie un jeton à envoyer ensuite dans « Authorization: Bearer ». */
export async function POST(req: Request) {
  const input = await readJson(req, body);
  if (!input.ok) return input.res;
  const r = await verifyCredentials(input.data, clientIpOf(req));
  if (!r.ok) return fail(r.code === "rate_limited" ? 429 : 401, r.code, MESSAGES[r.code] ?? MESSAGES.invalid);
  const token = await issueApiToken(r.user, input.data.device);
  return ok({ token, user: { id: r.user.id, email: r.user.email, name: r.user.name, role: r.user.role } });
}
