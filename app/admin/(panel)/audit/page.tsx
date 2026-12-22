import Link from "next/link";
import { DataTable } from "@/components/admin/data-table";
import { AdminHeader } from "@/components/admin/stat";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { tableParams } from "@/lib/server/admin-table";
import { requireAdmin } from "@/lib/server/dal";

export const metadata = { title: "Journal d'audit" };

const FAMILIES = [
  { value: "ACCESS", label: "Accès aux données", prefixes: ["ACCESS_", "VIEW_", "IMPERSONATE_", "USERS_EXPORT"] },
  { value: "USER", label: "Comptes", prefixes: ["USER_", "ADMIN_"] },
  { value: "CONTENT", label: "Contenu", prefixes: ["CONTENT_"] },
  { value: "PARSER", label: "Parser", prefixes: ["PARSER_"] },
  { value: "SYSTEM", label: "Système", prefixes: ["SYSTEM_"] },
];

/** Journal d'audit : lecture seule. La base refuse toute modification ou suppression (triggers). */
export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireAdmin();
  const p = tableParams(await searchParams, { sorts: ["createdAt", "action", "actorEmail"] as const, defaultSort: "createdAt", filters: ["family"], pageSize: 50 });
  const family = FAMILIES.find((f) => f.value === p.filters.family);
  const where: Prisma.AuditLogWhereInput = {
    ...(p.q
      ? { OR: [{ actorEmail: { contains: p.q } }, { action: { contains: p.q } }, { reason: { contains: p.q } }, { targetUserId: p.q }, { targetId: p.q }] }
      : {}),
    ...(family ? { AND: [{ OR: family.prefixes.map((x) => ({ action: { startsWith: x } })) }] } : {}),
  };
  const [total, rows] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({ where, orderBy: { [p.sort]: p.dir }, skip: p.skip, take: p.pageSize }),
  ]);
  return (
    <>
      <AdminHeader
        title="Journal d'audit"
        description="Qui, quoi, quand, pourquoi. Chaque accès aux données personnelles et chaque action d'administration y est inscrit ; les lignes ne peuvent être ni modifiées ni supprimées, même depuis la base."
      />
      <DataTable
        base="/admin/audit"
        params={p}
        total={total}
        caption="Journal d'audit"
        searchPlaceholder="Admin, action, motif ou identifiant…"
        filters={[{ name: "family", label: "Type", options: FAMILIES.map(({ value, label }) => ({ value, label })) }]}
        columns={[
          { key: "createdAt", label: "Quand", sortable: true },
          { key: "actorEmail", label: "Qui", sortable: true },
          { key: "action", label: "Quoi", sortable: true },
          { key: "target", label: "Cible" },
          { key: "reason", label: "Pourquoi", className: "min-w-64" },
        ]}
        rows={rows.map((r) => ({
          id: r.id,
          cells: [
            <span key="d" className="figures whitespace-nowrap">
              {fmt.dateShort(r.createdAt)} {fmt.time(r.createdAt)}
            </span>,
            <span key="a">
              {r.actorEmail}
              {r.ip && <span className="block text-xs text-muted-foreground">{r.ip}</span>}
            </span>,
            <code key="c" className="text-xs">{r.action}</code>,
            r.targetUserId ? (
              <Link key="t" href={`/admin/utilisateurs/${r.targetUserId}`} className="text-xs underline underline-offset-4">
                {r.targetType} · {r.targetUserId.slice(0, 10)}…
              </Link>
            ) : (
              <span key="t" className="text-xs text-muted-foreground">
                {r.targetType}
                {r.targetId ? ` · ${r.targetId.slice(0, 24)}` : ""}
              </span>
            ),
            <span key="r" className="break-words">{r.reason}</span>,
          ],
        }))}
      />
    </>
  );
}
