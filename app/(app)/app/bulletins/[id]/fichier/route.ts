import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/server/dal";
import { getDecrypted } from "@/lib/server/storage";

/** Fichier original déchiffré, servi uniquement à son propriétaire et jamais mis en cache. */
export async function GET(_req: Request, ctx: RouteContext<"/app/bulletins/[id]/fichier">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non connecté", { status: 401 });
  const { id } = await ctx.params;
  const p = await db.payslip.findFirst({ where: { id, userId: user.id }, select: { fileKey: true, mimeType: true, fileName: true } });
  if (!p) return new Response("Introuvable", { status: 404 });
  const data = await getDecrypted(p.fileKey);
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": p.mimeType,
      "Content-Disposition": `inline; filename="${p.fileName.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(p.fileName)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
