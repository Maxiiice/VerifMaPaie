import "server-only";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";

/**
 * Jetons de l'application mobile. Le jeton en clair n'est donné qu'une fois, à la connexion ;
 * la base n'en garde que l'empreinte SHA-256. Valable 90 jours, prolongé à l'usage (au plus une écriture par jour).
 */
const TTL_DAYS = 90;
const PREFIX = "vmp_";

export async function issueApiToken(user: { id: string; sessionVersion: number }, device: { name: string; platform: string }) {
  const token = `${PREFIX}${randomToken(32)}`;
  await db.apiToken.create({
    data: {
      userId: user.id,
      tokenHash: sha256(token),
      name: device.name.slice(0, 100) || "Application mobile",
      platform: device.platform.slice(0, 16),
      sessionVersion: user.sessionVersion,
      expiresAt: new Date(Date.now() + TTL_DAYS * 86_400_000),
    },
  });
  return token;
}

export function bearerOf(authorization: string | null | undefined): string | null {
  const m = /^Bearer\s+(vmp_[A-Za-z0-9_-]{20,200})$/.exec(authorization?.trim() ?? "");
  return m ? m[1] : null;
}

/** Utilisateur actif du jeton, ou null (jeton inconnu, expiré, mot de passe changé, compte suspendu). */
export async function userIdFromBearer(authorization: string | null | undefined): Promise<string | null> {
  const token = bearerOf(authorization);
  if (!token) return null;
  const row = await db.apiToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { status: true, sessionVersion: true } } } });
  const now = new Date();
  if (!row || row.expiresAt < now || row.user.status !== "ACTIVE" || row.user.sessionVersion !== row.sessionVersion) return null;
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > 86_400_000) {
    await db.apiToken
      .update({ where: { id: row.id }, data: { lastUsedAt: now, expiresAt: new Date(now.getTime() + TTL_DAYS * 86_400_000) } })
      .catch(() => undefined);
  }
  return row.userId;
}

export async function revokeApiToken(authorization: string | null | undefined) {
  const token = bearerOf(authorization);
  if (token) await db.apiToken.deleteMany({ where: { tokenHash: sha256(token) } });
}
