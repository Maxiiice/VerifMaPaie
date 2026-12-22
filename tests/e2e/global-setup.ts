import "dotenv/config";
import * as mariadb from "mariadb";

/** Remet à zéro le limiteur de débit : les tests créent plusieurs comptes depuis la même IP (5 inscriptions par heure). */
export async function resetRateLimit() {
  const conn = await mariadb.createConnection(process.env.DATABASE_URL!.replace(/^mysql:/, "mariadb:"));
  await conn.query("DELETE FROM RateLimit");
  await conn.end();
}

export default resetRateLimit;
