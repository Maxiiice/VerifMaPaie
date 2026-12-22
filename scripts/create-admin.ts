/**
 * Création (ou réinitialisation) d'un compte SUPER_ADMIN, avec double authentification TOTP obligatoire.
 *
 *   npm run admin:create -- --email admin@exemple.fr
 *
 * Pour donner les droits d'administration à un compte existant en gardant son mot de passe :
 *
 *   npm run admin:create -- --email moi@exemple.fr --garder-mot-de-passe
 *
 * Le mot de passe est demandé dans le terminal (ou lu dans ADMIN_PASSWORD pour l'automatisation).
 * Le secret TOTP est affiché UNE fois (QR code + URI) : scannez-le dans votre application d'authentification.
 */
import "dotenv/config";
import { createInterface } from "node:readline/promises";
import bcrypt from "bcryptjs";
import { generateSecret, generateURI } from "otplib";
import QRCode from "qrcode";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../lib/generated/prisma/client";
import { encryptString } from "../lib/crypto";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}

async function main() {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const email = (arg("email") ?? (await rl.question("E-mail de l'administrateur : "))).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("E-mail invalide.");
  const existing = await db.user.findUnique({ where: { email } });
  const keepPassword = process.argv.includes("--garder-mot-de-passe");
  if (keepPassword && !existing) throw new Error("--garder-mot-de-passe : aucun compte avec cet e-mail.");
  const password = keepPassword ? null : (process.env.ADMIN_PASSWORD ?? (await rl.question("Mot de passe (14 caractères minimum) : ")));
  rl.close();
  if (password !== null && (password.length < 14 || !/[A-Za-z]/.test(password) || !/\d/.test(password))) throw new Error("Mot de passe trop faible : 14 caractères minimum, lettres et chiffres.");

  const secret = generateSecret();
  const data = {
    role: "SUPER_ADMIN" as const,
    status: "ACTIVE" as const,
    totpSecretEnc: encryptString(secret),
    totpEnabled: true,
  };
  const user = existing
    ? await db.user.update({
        where: { email },
        data: { ...data, ...(password !== null ? { passwordHash: await bcrypt.hash(password, 12) } : {}), onboardedAt: existing.onboardedAt ?? new Date(), sessionVersion: { increment: 1 } },
      })
    : await db.user.create({ data: { ...data, passwordHash: await bcrypt.hash(password!, 12), onboardedAt: new Date(), email, name: "Administrateur" } });

  await db.auditLog.create({
    data: { actorId: user.id, actorEmail: email, action: existing ? "ADMIN_RESET_CLI" : "ADMIN_CREATE_CLI", targetType: "User", targetId: user.id, targetUserId: user.id, reason: "Script CLI create-admin", ip: "cli" },
  });

  const uri = generateURI({ issuer: "VérifMaPaie Admin", label: email, secret });
  console.log(`\nCompte SUPER_ADMIN ${existing ? "réinitialisé" : "créé"} : ${email}`);
  console.log("\nScannez ce QR code avec votre application d'authentification (affiché une seule fois) :\n");
  console.log(await QRCode.toString(uri, { type: "terminal", small: true }));
  console.log(`Ou saisissez la clé : ${secret}\n`);
  console.log("Connexion : /connexion ou /admin/connexion (e-mail, mot de passe et code à 6 chiffres).");
  console.log("Depuis l'application, le lien « Administration » mène à l'espace d'administration.");
}

main()
  .catch((e) => {
    console.error(`Erreur : ${e instanceof Error ? e.message : e}`);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
