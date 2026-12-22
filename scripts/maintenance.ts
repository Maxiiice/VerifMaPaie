/**
 * Maintenance horaire (cron PM2, voir DEPLOY.md) : comptes de démo expirés (et leurs fichiers chiffrés),
 * jetons de réinitialisation expirés, compteurs de limitation de débit échus.
 */
import "dotenv/config";
import { rm } from "node:fs/promises";
import path from "node:path";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../lib/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });
const files = path.resolve(process.env.STORAGE_DIR ?? "./storage", "files");

async function main() {
  const demos = await db.user.findMany({
    where: { isDemo: true, createdAt: { lt: new Date(Date.now() - 24 * 3600_000) } },
    select: { id: true, payslips: { select: { fileKey: true } } },
  });
  for (const u of demos) {
    await db.user.delete({ where: { id: u.id } });
    for (const p of u.payslips) if (/^[a-f0-9]{2}\/[A-Za-z0-9_-]{20,80}\.bin$/.test(p.fileKey)) await rm(path.join(files, p.fileKey), { force: true });
  }
  const tokens = await db.passwordResetToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  const limits = await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  const apiTokens = await db.apiToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  console.log(`[${new Date().toISOString()}] démos supprimées : ${demos.length}, jetons : ${tokens.count}, jetons d'application : ${apiTokens.count}, compteurs : ${limits.count}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
