import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "@/lib/db";
import { CLIENT_COOKIE, CLIENT_HEADER, platformOf } from "@/lib/client-platform";
import { todayKey } from "@/lib/time/tz";
import { userIdFromBearer } from "./api-token";
import { readImpersonation } from "./impersonation";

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
  /** Renseigné quand un administrateur agit dans cet espace (« se connecter en tant que »). */
  impersonatedBy: { id: string; email: string } | null;
};

const USER_SELECT = {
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
} as const;

type Row = { id: string; email: string; name: string | null; role: CurrentUser["role"]; isDemo: boolean; onboardedAt: Date | null; toleranceCents: number; alertSettings: unknown };
const toCurrent = (u: Row, impersonatedBy: CurrentUser["impersonatedBy"] = null): CurrentUser => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  isDemo: u.isDemo,
  onboardedAt: u.onboardedAt,
  toleranceCents: u.toleranceCents,
  alertSettings: u.alertSettings,
  impersonatedBy,
});

/** Titulaire réel de la session (jamais l'utilisateur incarné). */
export const getSessionUser = cache(async (): Promise<CurrentUser | null> => {
  // Lecture de session = donnée de requête : jamais dans le shell prérendu
  await io();
  const session = await auth();
  let id = session?.user?.id;
  let sv = (session as unknown as { sv?: number } | null)?.sv;
  let viaToken = false;
  if (!id) {
    // Application mobile : jeton « Authorization: Bearer », déjà vérifié (expiration, version de session, statut)
    id = (await userIdFromBearer((await headers()).get("authorization"))) ?? undefined;
    if (!id) return null;
    viaToken = true;
  }
  const user = await db.user.findUnique({
    where: { id },
    select: USER_SELECT,
  });
  if (viaToken) sv = user?.sessionVersion;
  if (!user || user.status !== "ACTIVE" || user.sessionVersion !== sv) return null;

  // Activité quotidienne (actifs J/S/M) — au plus une écriture par jour
  const today = todayKey();
  if (!user.lastSeenAt || todayKey(user.lastSeenAt) !== today) {
    const day = new Date(`${today}T00:00:00.000Z`);
    const [h, c] = await Promise.all([headers(), cookies()]);
    const client = platformOf(h.get(CLIENT_HEADER), c.get(CLIENT_COOKIE)?.value, h.get("user-agent"));
    await Promise.all([
      db.user.update({ where: { id }, data: { lastSeenAt: new Date() } }),
      db.activityDay.upsert({ where: { userId_day: { userId: id, day } }, create: { userId: id, day, client }, update: {} }),
    ]).catch(() => undefined);
  }
  return toCurrent(user);
});

/**
 * Utilisateur dont on affiche et modifie les données : le titulaire de la session, ou le compte
 * incarné par un administrateur. L'incarnation ne met pas à jour l'activité de l'utilisateur.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const real = await getSessionUser();
  if (!real || real.role !== "SUPER_ADMIN") return real;
  if (!(await auth())) return real;
  const targetId = await readImpersonation(real.id);
  if (!targetId) return real;
  const target = await db.user.findUnique({ where: { id: targetId }, select: USER_SELECT });
  if (!target || target.role !== "USER") return real;
  return toCurrent(target, { id: real.id, email: real.email });
});

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/connexion");
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getSessionUser();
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
