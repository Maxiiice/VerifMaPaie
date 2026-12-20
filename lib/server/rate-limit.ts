import "server-only";
import { db } from "@/lib/db";

export type RateLimitResult = { ok: boolean; remaining: number; retryAfterSec: number };

/**
 * Limiteur à fenêtre fixe stocké en base (fonctionne avec plusieurs processus PM2).
 * Une seule requête atomique INSERT … ON DUPLICATE KEY UPDATE.
 */
export async function rateLimit(key: string, limit: number, windowSec: number): Promise<RateLimitResult> {
  const k = key.slice(0, 191);
  try {
    await db.$executeRaw`
      INSERT INTO RateLimit (\`key\`, \`count\`, resetAt)
      VALUES (${k}, 1, DATE_ADD(NOW(3), INTERVAL ${windowSec} SECOND))
      ON DUPLICATE KEY UPDATE
        \`count\` = IF(resetAt < NOW(3), 1, \`count\` + 1),
        resetAt = IF(resetAt < NOW(3), DATE_ADD(NOW(3), INTERVAL ${windowSec} SECOND), resetAt)`;
    const row = await db.rateLimit.findUnique({ where: { key: k } });
    if (!row) return { ok: true, remaining: limit - 1, retryAfterSec: 0 };
    const retry = Math.max(0, Math.ceil((row.resetAt.getTime() - Date.now()) / 1000));
    return { ok: row.count <= limit, remaining: Math.max(0, limit - row.count), retryAfterSec: retry };
  } catch {
    // En cas de panne du limiteur, on ne bloque pas le service
    return { ok: true, remaining: limit, retryAfterSec: 0 };
  }
}
