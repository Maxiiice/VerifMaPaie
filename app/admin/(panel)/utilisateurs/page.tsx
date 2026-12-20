import Link from "next/link";
import { Download } from "lucide-react";
import { DataTable } from "@/components/admin/data-table";
import { AdminHeader } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import { tableParams } from "@/lib/server/admin-table";
import { requireAdmin } from "@/lib/server/dal";
import { USER_FILTERS, USER_SORTS, userWhere } from "./query";

export const metadata = { title: "Utilisateurs" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/utilisateurs">) {
  await requireAdmin();
  const p = tableParams(await searchParams, { sorts: USER_SORTS, defaultSort: "createdAt", filters: USER_FILTERS });
  const where = userWhere(p);
  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      orderBy: { [p.sort]: p.dir },
      skip: p.skip,
      take: p.pageSize,
      select: { id: true, email: true, name: true, role: true, status: true, isDemo: true, createdAt: true, lastSeenAt: true, _count: { select: { contracts: true, payslips: true } } },
    }),
  ]);
  const exportQuery = new URLSearchParams({ q: p.q, ...p.filters }).toString();
  return (
    <>
      <AdminHeader title="Utilisateurs" description="Gestion des comptes. Les données personnelles détaillées (heures, bulletins) ne s'ouvrent qu'avec un motif, inscrit au journal d'audit." />
      <DataTable
        base="/admin/utilisateurs"
        params={p}
        total={total}
        caption="Liste des utilisateurs"
        searchPlaceholder="E-mail ou nom…"
        filters={[
          { name: "status", label: "Statut", options: [{ value: "ACTIVE", label: "Actif" }, { value: "SUSPENDED", label: "Suspendu" }] },
          { name: "role", label: "Rôle", options: [{ value: "USER", label: "Utilisateur" }, { value: "SUPER_ADMIN", label: "Administrateur" }] },
          { name: "demo", label: "Démo", options: [{ value: "non", label: "Comptes réels" }, { value: "oui", label: "Démos" }] },
        ]}
        columns={[
          { key: "email", label: "Compte", sortable: true },
          { key: "status", label: "Statut" },
          { key: "createdAt", label: "Inscription", sortable: true },
          { key: "lastSeenAt", label: "Dernière visite", sortable: true },
          { key: "contracts", label: "Contrats", align: "right" },
          { key: "payslips", label: "Bulletins", align: "right" },
        ]}
        rows={users.map((u) => ({
          id: u.id,
          cells: [
            <Link key="e" href={`/admin/utilisateurs/${u.id}`} className="font-medium underline-offset-4 hover:underline">
              {u.email}
              {u.name && <span className="block text-xs font-normal text-muted-foreground">{u.name}</span>}
            </Link>,
            <span key="s" className="flex flex-wrap gap-1">
              <Badge variant={u.status === "ACTIVE" ? "ok" : "gap"}>{u.status === "ACTIVE" ? "Actif" : "Suspendu"}</Badge>
              {u.role === "SUPER_ADMIN" && <Badge variant="marker">Admin</Badge>}
              {u.isDemo && <Badge variant="unset">Démo</Badge>}
            </span>,
            fmt.dateShort(u.createdAt),
            u.lastSeenAt ? fmt.dateShort(u.lastSeenAt) : "—",
            u._count.contracts,
            u._count.payslips,
          ],
        }))}
      />
      <details className="mt-6 max-w-xl rounded-2xl border bg-card p-4">
        <summary className="flex cursor-pointer items-center gap-2 font-medium">
          <Download className="size-4" aria-hidden /> Exporter la sélection en CSV
        </summary>
        <form method="post" action={`/admin/utilisateurs/export?${exportQuery}`} className="mt-3 grid gap-3">
          <label htmlFor="export-reason" className="text-sm">
            Motif de l&apos;export (inscrit au journal d&apos;audit)
          </label>
          <Input id="export-reason" name="reason" required minLength={10} maxLength={500} />
          <Button type="submit" variant="outline" className="w-fit">
            Télécharger le CSV
          </Button>
        </form>
      </details>
    </>
  );
}
