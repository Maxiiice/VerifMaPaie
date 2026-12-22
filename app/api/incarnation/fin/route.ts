import { audit, DIRECT_ACCESS_REASON } from "@/lib/server/audit";
import { getSessionUser } from "@/lib/server/dal";
import { readImpersonation, stopImpersonation } from "@/lib/server/impersonation";
import { isSameOrigin } from "@/lib/server/request";

/** Fin de « se connecter en tant que » : retour à la fiche du compte dans l'administration. */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response("Origine refusée", { status: 403 });
  const admin = await getSessionUser();
  const targetId = admin?.role === "SUPER_ADMIN" ? await readImpersonation(admin.id) : null;
  await stopImpersonation();
  if (!admin || !targetId) return new Response(null, { status: 303, headers: { Location: admin ? "/admin" : "/connexion" } });
  await audit(admin, { action: "IMPERSONATE_STOP", targetType: "User", targetId, targetUserId: targetId, reason: DIRECT_ACCESS_REASON });
  return new Response(null, { status: 303, headers: { Location: `/admin/utilisateurs/${targetId}` } });
}
