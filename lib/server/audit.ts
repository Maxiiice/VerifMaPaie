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

/** Durée d'un accès aux données personnelles ouvert avec un motif. */
export const DATA_ACCESS_MINUTES = 30;

/** Dernier accès aux données d'un utilisateur, encore valide, ouvert par cet administrateur. */
export async function activeDataAccess(actorId: string, targetUserId: string) {
  return db.auditLog.findFirst({
    where: { actorId, targetUserId, action: "ACCESS_USER_DATA", createdAt: { gte: new Date(Date.now() - DATA_ACCESS_MINUTES * 60_000) } },
    orderBy: { createdAt: "desc" },
  });
}
