import { db } from "@/lib/db";
import { audit, DIRECT_ACCESS_REASON } from "@/lib/server/audit";
import { getSessionUser } from "@/lib/server/dal";
import { IMPERSONATION_MINUTES, startImpersonation } from "@/lib/server/impersonation";
import { isSameOrigin } from "@/lib/server/request";

/**
 * « Se connecter en tant que » : formulaire HTML classique (POST puis 303), pour une navigation
 * complète qui ne réutilise aucune page mise en cache côté client.
 */
export async function POST(req: Request, ctx: RouteContext<"/admin/utilisateurs/[id]/incarner">) {
  if (!isSameOrigin(req)) return new Response("Origine refusée", { status: 403 });
  const admin = await getSessionUser();
  if (!admin || admin.role !== "SUPER_ADMIN") return new Response("Accès refusé", { status: 403 });
  const { id } = await ctx.params;
  const target = await db.user.findUnique({ where: { id }, select: { id: true, role: true } });
  if (!target) return new Response("Introuvable", { status: 404 });
  if (target.role !== "USER") return new Response("Un compte administrateur ne peut pas être incarné.", { status: 400 });
  await startImpersonation(admin.id, target.id);
  await audit(admin, {
    action: "IMPERSONATE_START",
    targetType: "User",
    targetId: target.id,
    targetUserId: target.id,
    reason: DIRECT_ACCESS_REASON,
    metadata: { minutes: IMPERSONATION_MINUTES },
  });
  return new Response(null, { status: 303, headers: { Location: "/app" } });
}
