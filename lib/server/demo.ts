import "server-only";
import { db } from "@/lib/db";
import { removeStored } from "./storage";

export const DEMO_TTL_HOURS = 24;

/** Supprime les comptes de démonstration expirés et leurs fichiers chiffrés. */
export async function purgeExpiredDemos(): Promise<number> {
  const old = await db.user.findMany({
    where: { isDemo: true, createdAt: { lt: new Date(Date.now() - DEMO_TTL_HOURS * 3600_000) } },
    select: { id: true, payslips: { select: { fileKey: true } } },
    take: 200,
  });
  for (const u of old) {
    await db.user.delete({ where: { id: u.id } });
    await Promise.all(u.payslips.map((p) => removeStored(p.fileKey)));
  }
  return old.length;
}
