import "server-only";
import { db } from "@/lib/db";
import type { CurrentUser } from "./dal";
import { clientIp } from "./request";

/**
 * Journal d'audit des actions d'administration. Inaltérable : des triggers MySQL refusent toute
 * modification ou suppression d'une ligne d'AuditLog (voir la migration initiale).
 */
export async function audit(
  actor: Pick<CurrentUser, "id" | "email">,
  entry: { action: string; targetType: string; targetId?: string | null; targetUserId?: string | null; reason: string; metadata?: Record<string, unknown> },
) {
  await db.auditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      action: entry.action.slice(0, 60),
      targetType: entry.targetType.slice(0, 40),
      targetId: entry.targetId ?? null,
      targetUserId: entry.targetUserId ?? null,
      reason: entry.reason.slice(0, 500),
      ip: (await clientIp()).slice(0, 64),
      metadata: (entry.metadata ?? undefined) as never,
    },
  });
}

export const DIRECT_ACCESS_REASON = "Accès administrateur direct";

/**
 * Consultation des données personnelles d'un utilisateur par un administrateur : inscrite
 * automatiquement au journal. Une seule ligne par administrateur, compte et type de vue
 * toutes les 10 minutes, pour garder le journal lisible.
 */
export async function logDataView(actor: Pick<CurrentUser, "id" | "email">, targetUserId: string, action = "VIEW_USER_DATA", metadata?: Record<string, unknown>) {
  const recent = await db.auditLog.findFirst({
    where: { actorId: actor.id, targetUserId, action, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
    select: { id: true, metadata: true },
  });
  if (recent && JSON.stringify(recent.metadata ?? null) === JSON.stringify(metadata ?? null)) return;
  await audit(actor, { action, targetType: "User", targetId: targetUserId, targetUserId, reason: DIRECT_ACCESS_REASON, metadata });
}

/** Consultation d'une liste transversale (tous les comptes) : une ligne de journal par liste et par 10 minutes. */
export async function logListView(actor: Pick<CurrentUser, "id" | "email">, list: string) {
  const recent = await db.auditLog.findFirst({
    where: { actorId: actor.id, action: "VIEW_DATA_LIST", targetId: list, createdAt: { gte: new Date(Date.now() - 10 * 60_000) } },
    select: { id: true },
  });
  if (recent) return;
  await audit(actor, { action: "VIEW_DATA_LIST", targetType: "List", targetId: list, reason: DIRECT_ACCESS_REASON });
}
