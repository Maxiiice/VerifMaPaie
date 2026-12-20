import { db } from "@/lib/db";
import { activeDataAccess, audit } from "@/lib/server/audit";
import { getCurrentUser } from "@/lib/server/dal";
import { getDecrypted } from "@/lib/server/storage";

/** Fichier de bulletin servi à un administrateur : accès à motif ouvert exigé, consultation journalisée. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/utilisateurs/[id]/bulletins/[payslipId]">) {
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "SUPER_ADMIN") return new Response("Accès refusé", { status: 403 });
  const { id, payslipId } = await ctx.params;
  const access = await activeDataAccess(admin.id, id);
  if (!access) return new Response("Ouvrez d'abord l'accès aux données de cet utilisateur, avec un motif.", { status: 403 });
  const p = await db.payslip.findFirst({ where: { id: payslipId, userId: id }, select: { fileKey: true, mimeType: true, fileName: true } });
  if (!p) return new Response("Introuvable", { status: 404 });
  await audit(admin, { action: "VIEW_PAYSLIP_FILE", targetType: "Payslip", targetId: payslipId, targetUserId: id, reason: access.reason });
  const data = await getDecrypted(p.fileKey);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": p.mimeType,
      "Content-Disposition": `inline; filename="${p.fileName.replace(/[^\w.-]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
