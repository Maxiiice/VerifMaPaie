/**
 * Données de démonstration (FICTIVES) pour un environnement de développement ou de recette :
 *  - 1 administrateur (2FA TOTP : la clé est affichée une seule fois) ;
 *  - 3 salariés : intérimaire, CDI, CDD, chacun avec un contrat, un profil de paie d'exemple et
 *    deux mois de pointages ; l'intérimaire a un bulletin comportant une erreur volontaire
 *    (heures supplémentaires sous-majorées).
 *
 *   npm run db:seed
 *
 * Mots de passe : SEED_PASSWORD (défaut « Demo-verifmapaie-2026 »). Relancer le seed recrée ces comptes.
 * Lancé avec la condition « react-server » pour pouvoir importer les modules serveur de l'application.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import { generateSecret } from "otplib";
import { encryptString } from "@/lib/crypto";
import { db } from "@/lib/db";
import { createSampleData, type SampleKind } from "@/lib/server/sample-data";
import { removeStored } from "@/lib/server/storage";

const PASSWORD = process.env.SEED_PASSWORD ?? "Demo-verifmapaie-2026";

const USERS: { email: string; name: string; kind: SampleKind; withPayslip: boolean }[] = [
  { email: "interim@verifmapaie.test", name: "Inès (intérim)", kind: "INTERIM", withPayslip: true },
  { email: "cdi@verifmapaie.test", name: "Karim (CDI)", kind: "CDI", withPayslip: false },
  { email: "cdd@verifmapaie.test", name: "Léa (CDD)", kind: "CDD", withPayslip: false },
];

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_FORCE !== "1") {
    throw new Error("Seed refusé en production (SEED_FORCE=1 pour forcer).");
  }
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const now = new Date();

  const adminEmail = "admin@verifmapaie.test";
  const secret = generateSecret();
  const old = await db.payslip.findMany({ where: { user: { email: { in: USERS.map((u) => u.email) } } }, select: { fileKey: true } });
  await db.user.deleteMany({ where: { email: { in: USERS.map((u) => u.email) } } });
  await Promise.all(old.map((p) => removeStored(p.fileKey).catch(() => undefined)));
  const adminData = { role: "SUPER_ADMIN" as const, passwordHash, totpSecretEnc: encryptString(secret), totpEnabled: true, onboardedAt: now, name: "Administrateur" };
  const admin = await db.user.upsert({ where: { email: adminEmail }, create: { email: adminEmail, ...adminData }, update: { ...adminData, sessionVersion: { increment: 1 } } });
  await db.auditLog.create({ data: { actorId: admin.id, actorEmail: adminEmail, action: "ADMIN_CREATE_SEED", targetType: "User", targetId: admin.id, targetUserId: admin.id, reason: "Seed de développement", ip: "cli" } });

  for (const u of USERS) {
    const user = await db.user.create({ data: { email: u.email, name: u.name, passwordHash, onboardedAt: now } });
    await createSampleData(user.id, u.kind, { withPayslip: u.withPayslip });
    console.log(`✓ ${u.email} (${u.kind}${u.withPayslip ? ", bulletin avec erreur volontaire" : ""})`);
  }

  console.log(`\n✓ ${adminEmail} (SUPER_ADMIN) — clé TOTP : ${secret}`);
  console.log(`Mot de passe de tous les comptes : ${PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
