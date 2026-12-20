import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { todayKey } from "@/lib/time/tz";

/**
 * Data Access Layer : point unique de lecture de la session.
 * Chaque appel revérifie en base le statut et la version de session
 * (une suspension ou un reset de mot de passe invalide immédiatement les sessions).
 */
export type CurrentUser = {
  id: string;
  email: string;
  name: string | null;
  role: "USER" | "SUPER_ADMIN";
  isDemo: boolean;
  onboardedAt: Date | null;
  toleranceCents: number;
  alertSettings: unknown;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Lecture de session = donnée de requête : jamais dans le shell prérendu
  await io();
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const sv = (session as unknown as { sv?: number }).sv;
  const user = await db.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      status: true,
      sessionVersion: true,
      isDemo: true,
      onboardedAt: true,
      toleranceCents: true,
      alertSettings: true,
      lastSeenAt: true,
    },
  });
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== sv) return null;

  // Activité quotidienne (actifs J/S/M) — au plus une écriture par jour
  const today = todayKey();
  if (!user.lastSeenAt || todayKey(user.lastSeenAt) !== today) {
    const day = new Date(`${today}T00:00:00.000Z`);
    await Promise.all([
      db.user.update({ where: { id }, data: { lastSeenAt: new Date() } }),
      db.activityDay.upsert({ where: { userId_day: { userId: id, day } }, create: { userId: id, day }, update: {} }),
    ]).catch(() => undefined);
  }
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    isDemo: user.isDemo,
    onboardedAt: user.onboardedAt,
    toleranceCents: user.toleranceCents,
    alertSettings: user.alertSettings,
  };
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/admin/connexion");
  if (user.role !== "SUPER_ADMIN") forbidden();
  return user;
}

/** Vérifie qu'un contrat appartient bien à l'utilisateur (anti-IDOR). */
export async function ownedContract(userId: string, contractId: string) {
  const c = await db.contract.findFirst({ where: { id: contractId, userId } });
  if (!c) throw new Error("Contrat introuvable");
  return c;
}
