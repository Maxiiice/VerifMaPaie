/**
 * Envoi des rappels de pointage (Web Push et notifications de l'application mobile). À lancer toutes les 15 minutes (cron PM2, voir DEPLOY.md).
 * Un utilisateur est notifié si son heure de rappel tombe dans le quart d'heure courant (heure de Paris)
 * et qu'il n'a encore rien pointé aujourd'hui. Aucune donnée personnelle dans la notification.
 */
import "dotenv/config";
import webpush from "web-push";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../lib/generated/prisma/client";
import { nativePushConfigured, sendNative } from "../lib/push/native";

const db = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

function parisNow(d = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  const slot = `${parts.hour}:${String(Math.floor(Number(parts.minute) / 15) * 15).padStart(2, "0")}`;
  return { slot, day: `${parts.year}-${parts.month}-${parts.day}` };
}

const MESSAGE = "Vous n'avez rien pointé aujourd'hui. Un instant pour noter vos heures ?";

async function main() {
  const { VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT } = process.env;
  const web = !!(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY);
  const native = nativePushConfigured();
  if (!web && !native.ios && !native.android) {
    console.log("Ni VAPID, ni APNs, ni FCM configuré : aucun rappel envoyé.");
    return;
  }
  if (web) webpush.setVapidDetails(VAPID_SUBJECT || "mailto:contact@example.org", VAPID_PUBLIC_KEY!, VAPID_PRIVATE_KEY!);
  const { slot, day } = parisNow();
  // Début de la journée à Paris, approché par la veille 22:00 UTC puis filtré par date locale
  const since = new Date(`${day}T00:00:00Z`);
  since.setUTCHours(since.getUTCHours() - 2);
  const users = await db.user.findMany({
    where: { reminderTime: slot, status: "ACTIVE", isDemo: false, OR: [{ pushSubscriptions: { some: {} } }, { nativePushTokens: { some: {} } }] },
    select: { id: true, pushSubscriptions: true, nativePushTokens: true, entries: { where: { start: { gte: since } }, select: { start: true }, take: 50 } },
  });
  let sent = 0;
  for (const u of users) {
    const today = u.entries.some((e) => parisNow(e.start).day === day);
    if (today) continue;
    for (const t of u.nativePushTokens) {
      if (!native[t.platform as "ios" | "android"]) continue;
      const res = await sendNative(t.platform, t.token, { title: "VérifMaPaie", body: MESSAGE, url: "/app" });
      if (res.ok) sent++;
      else if (res.invalidToken) await db.nativePushToken.delete({ where: { id: t.id } }).catch(() => {});
      else console.warn(`Notification ${t.platform} non envoyée : ${res.error}`);
    }
    if (!web) continue;
    for (const s of u.pushSubscriptions) {
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: "VérifMaPaie", body: MESSAGE, url: "/app" }),
          { TTL: 3600 },
        );
        sent++;
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await db.pushSubscription.delete({ where: { id: s.id } }).catch(() => {});
      }
    }
  }
  console.log(`[${new Date().toISOString()}] créneau ${slot} : ${users.length} utilisateur(s), ${sent} notification(s).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
