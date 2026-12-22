import "server-only";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { rateLimit } from "./rate-limit";
import { verifyTotp } from "./totp";

/** Vérification e-mail + mot de passe (+ code 2FA des administrateurs), commune au site et à l'application mobile. */
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(191),
  password: z.string().min(1).max(200),
  totp: z
    .string()
    .trim()
    .regex(/^\d{6}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

export type CredentialError = "invalid" | "rate_limited" | "suspended" | "totp_required" | "totp_invalid" | "totp_setup";
export type VerifiedUser = { id: string; email: string; name: string | null; role: "USER" | "SUPER_ADMIN"; sessionVersion: number };

// Empreinte factice : comparaison systématique pour lisser le temps de réponse
const DUMMY_HASH = "$2b$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv";

export async function verifyCredentials(raw: unknown, ip: string): Promise<{ ok: true; user: VerifiedUser } | { ok: false; code: CredentialError }> {
  const parsed = credentialsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: "invalid" };
  const { email, password, totp } = parsed.data;
  const limit = await rateLimit(`login:${email}:${ip}`, 8, 15 * 60);
  if (!limit.ok) return { ok: false, code: "rate_limited" };

  const user = await db.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return { ok: false, code: "invalid" };
  if (user.status !== "ACTIVE") return { ok: false, code: "suspended" };
  if (user.role === "SUPER_ADMIN") {
    if (!user.totpEnabled) return { ok: false, code: "totp_setup" };
    if (!totp) return { ok: false, code: "totp_required" };
    if (!(await verifyTotp(user.totpSecretEnc, totp))) return { ok: false, code: "totp_invalid" };
  }
  return { ok: true, user: { id: user.id, email: user.email, name: user.name, role: user.role, sessionVersion: user.sessionVersion } };
}
