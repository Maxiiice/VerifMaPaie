import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../lib/generated/prisma/client";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });
db.user
  .count()
  .then((n) => {
    console.log(`Connexion OK — ${n} utilisateur(s)`);
    return db.$disconnect();
  })
  .catch((e) => {
    console.error("Connexion impossible :", e.message);
    process.exit(1);
  });
