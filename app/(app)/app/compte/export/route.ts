import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/server/dal";
import { rateLimit } from "@/lib/server/rate-limit";
import { listImportDocs } from "@/lib/server/import";

/**
 * Export de toutes les données du compte (droit d'accès et de portabilité, RGPD art. 15 et 20), en JSON.
 * Exclus : empreinte du mot de passe, secrets techniques. Les fichiers de bulletins se téléchargent un à un
 * depuis chaque bulletin. Inclut les accès d'administrateurs aux données du compte.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return new Response("Non connecté", { status: 401 });
  const limit = await rateLimit(`export:${user.id}`, 10, 60 * 60);
  if (!limit.ok) return new Response("Trop d'exports, réessayez plus tard.", { status: 429 });
  const [account, contracts, entries, expenses, templates, payslips, leaves, activity, devices, appDevices, identities, appSessions, adminAccess, pendingImports] = await Promise.all([
    db.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { id: true, email: true, name: true, role: true, status: true, createdAt: true, updatedAt: true, onboardedAt: true, lastSeenAt: true, toleranceCents: true, alertSettings: true, reminderTime: true },
    }),
    db.contract.findMany({ where: { userId: user.id }, include: { profiles: true, missions: true } }),
    db.timeEntry.findMany({ where: { userId: user.id }, orderBy: { start: "asc" } }),
    db.expense.findMany({ where: { userId: user.id } }),
    db.shiftTemplate.findMany({ where: { userId: user.id } }),
    db.payslip.findMany({
      where: { userId: user.id },
      omit: { textEnc: true, fileKey: true },
      include: { lines: { orderBy: { position: "asc" } }, checks: { include: { findings: true } } },
    }),
    db.leaveEntry.findMany({ where: { userId: user.id } }),
    db.activityDay.findMany({ where: { userId: user.id }, select: { day: true } }),
    db.pushSubscription.findMany({ where: { userId: user.id }, select: { createdAt: true } }),
    db.nativePushToken.findMany({ where: { userId: user.id }, select: { platform: true, appVersion: true, createdAt: true } }),
    db.oAuthIdentity.findMany({ where: { userId: user.id }, select: { provider: true, email: true, createdAt: true, lastUsedAt: true } }),
    db.apiToken.findMany({ where: { userId: user.id }, select: { name: true, platform: true, createdAt: true, lastUsedAt: true, expiresAt: true } }),
    db.auditLog.findMany({ where: { targetUserId: user.id }, select: { createdAt: true, action: true, reason: true }, orderBy: { createdAt: "asc" } }),
    listImportDocs(user.id),
  ]);
  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      notice: "Export VérifMaPaie de vos données personnelles. Les fichiers originaux des bulletins se téléchargent depuis chaque bulletin.",
      account,
      contracts,
      timeEntries: entries,
      expenses,
      shiftTemplates: templates,
      payslips,
      leaves,
      activityDays: activity.map((a) => a.day),
      reminderDevices: devices.length,
      mobileAppDevices: appDevices,
      // Connexions de l'application mobile (le jeton lui-même n'est jamais exporté)
      mobileAppSessions: appSessions,
      linkedSignIns: identities,
      administratorAccess: adminAccess,
      pendingImports,
    },
    (_k, v) => (typeof v === "bigint" ? v.toString() : v),
    2,
  );
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="verifmapaie-mes-donnees-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
