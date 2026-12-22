import { db } from "@/lib/db";
import { logDataView } from "@/lib/server/audit";
import { getSessionUser } from "@/lib/server/dal";
import { getDecrypted } from "@/lib/server/storage";

/** Fichier de bulletin servi à un administrateur : chaque consultation est journalisée automatiquement. */
export async function GET(_req: Request, ctx: RouteContext<"/admin/utilisateurs/[id]/bulletins/[payslipId]">) {
  const admin = await getSessionUser();
  if (!admin || admin.role !== "SUPER_ADMIN") return new Response("Accès refusé", { status: 403 });
  const { id, payslipId } = await ctx.params;
  const p = await db.payslip.findFirst({ where: { id: payslipId, userId: id }, select: { fileKey: true, mimeType: true, fileName: true } });
  if (!p) return new Response("Introuvable", { status: 404 });
  await logDataView(admin, id, "VIEW_PAYSLIP_FILE", { payslipId });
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
