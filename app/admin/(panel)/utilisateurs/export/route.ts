import { z } from "zod";
import { db } from "@/lib/db";
import { tableParams } from "@/lib/server/admin-table";
import { audit } from "@/lib/server/audit";
import { getCurrentUser } from "@/lib/server/dal";
import { isSameOrigin } from "@/lib/server/request";
import { USER_FILTERS, USER_SORTS, userWhere } from "../query";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Export CSV des comptes (POST avec motif obligatoire, journalisé). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response("Origine refusée", { status: 403 });
  const admin = await getCurrentUser();
  if (!admin || admin.role !== "SUPER_ADMIN") return new Response("Accès refusé", { status: 403 });
  const reason = z.string().trim().min(10).max(500).safeParse((await req.formData()).get("reason"));
  if (!reason.success) return new Response("Motif obligatoire (10 caractères minimum).", { status: 400 });
  const sp = Object.fromEntries(new URL(req.url).searchParams);
  const p = tableParams(sp, { sorts: USER_SORTS, defaultSort: "createdAt", filters: USER_FILTERS });
  const users = await db.user.findMany({
    where: userWhere(p),
    orderBy: { createdAt: "desc" },
    take: 50_000,
    select: { id: true, email: true, name: true, role: true, status: true, isDemo: true, createdAt: true, lastSeenAt: true, _count: { select: { contracts: true, payslips: true, entries: true } } },
  });
  await audit(admin, { action: "USERS_EXPORT_CSV", targetType: "User", reason: reason.data, metadata: { count: users.length, filters: p.filters, q: p.q } });
  const lines = [
    ["id", "email", "nom", "role", "statut", "demo", "inscription", "derniere_visite", "contrats", "bulletins", "pointages"].join(";"),
    ...users.map((u) =>
      [u.id, u.email, u.name, u.role, u.status, u.isDemo ? "oui" : "non", u.createdAt.toISOString(), u.lastSeenAt?.toISOString(), u._count.contracts, u._count.payslips, u._count.entries].map(cell).join(";"),
    ),
  ];
  return new Response("\ufeff" + lines.join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="utilisateurs-${new Date().toISOString().slice(0, 10)}.csv"`, "Cache-Control": "no-store" },
  });
}
