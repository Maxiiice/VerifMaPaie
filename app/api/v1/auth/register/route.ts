import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { issueApiToken } from "@/lib/server/api-token";
import { clientIpOf, deviceSchema, fail, ok, readJson } from "@/lib/server/api";
import { sendTemplatedEmail } from "@/lib/server/mailer";
import { rateLimit } from "@/lib/server/rate-limit";
import { flag } from "@/lib/server/settings";
import { SITE } from "@/lib/site";
import { emailSchema, passwordSchema } from "@/lib/validation/auth";

const body = z.object({
  name: z.string().trim().max(120).optional(),
  email: emailSchema,
  password: passwordSchema,
  consent: z.literal(true, { error: "Merci d'accepter la politique de confidentialité" }),
  device: deviceSchema,
});

/** Création de compte depuis l'application (mêmes règles que le site), connexion immédiate. */
export async function POST(req: Request) {
  if (!(await flag("signup"))) return fail(403, "closed", "Les inscriptions sont momentanément fermées.");
  if (!(await rateLimit(`register:${clientIpOf(req)}`, 5, 60 * 60)).ok) return fail(429, "rate_limited", "Trop d'inscriptions depuis cette connexion. Réessayez plus tard.");
  const input = await readJson(req, body);
  if (!input.ok) return input.res;
  const { email, password, name, device } = input.data;
  if (await db.user.findUnique({ where: { email }, select: { id: true } })) {
    return fail(409, "exists", "Un compte existe déjà avec cette adresse.", { fieldErrors: { email: ["Un compte existe déjà avec cette adresse."] } });
  }
  const user = await db.user.create({ data: { email, passwordHash: await bcrypt.hash(password, 12), name: name || null } });
  await sendTemplatedEmail("welcome", email, { name: name || "", appUrl: SITE.url }).catch(() => undefined);
  const token = await issueApiToken(user, device);
  return ok({ token, user: { id: user.id, email: user.email, name: user.name, role: user.role } }, 201);
}
