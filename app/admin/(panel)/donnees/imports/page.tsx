import Link from "next/link";
import { DataTable } from "@/components/admin/data-table";
import { AdminHeader } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { tableParams } from "@/lib/server/admin-table";
import { logListView } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/dal";
import { DATA_DESCRIPTION, DataTabs } from "../tabs";

export const metadata = { title: "Imports en attente" };

const KIND = { PAYSLIP: ["Bulletin", "ok"], CONTRACT: ["Contrat", "marker"], UNKNOWN: ["Non reconnu", "unset"] } as const;

/** Documents déposés à l'import initial, pas encore validés dans un récapitulatif. */
export default async function PendingImportsPage({ searchParams }: PageProps<"/admin/donnees/imports">) {
  const admin = await requireAdmin();
  const p = tableParams(await searchParams, { sorts: ["createdAt"] as const, defaultSort: "createdAt", filters: ["kind"] });
  const f = p.filters;
  const where: Prisma.ImportDocWhereInput = {
    ...(p.q ? { OR: [{ user: { email: { contains: p.q } } }, { fileName: { contains: p.q } }] } : {}),
    ...(f.kind && f.kind in KIND ? { kind: f.kind as keyof typeof KIND } : {}),
  };
  const [total, rows, users] = await Promise.all([
    db.importDoc.count({ where }),
    db.importDoc.findMany({
      where,
      orderBy: { createdAt: p.dir },
      skip: p.skip,
      take: p.pageSize,
      select: { id: true, kind: true, fileName: true, createdAt: true, user: { select: { id: true, email: true } }, payslip: { select: { periodMonth: true, parseStatus: true } } },
    }),
    db.importDoc.groupBy({ by: ["userId"], where }),
  ]);
  await logListView(admin, "imports");
  return (
    <>
      <AdminHeader title="Données" description={DATA_DESCRIPTION} />
      <DataTabs current="/admin/donnees/imports" />
      <p className="mb-4 text-sm text-muted-foreground">
        {total.toLocaleString("fr-FR")} document(s) en attente chez {users.length} compte(s). Ils disparaissent de cette liste quand l&apos;utilisateur valide son récapitulatif.
      </p>
      <DataTable
        base="/admin/donnees/imports"
        params={p}
        total={total}
        caption="Documents d'import en attente"
        searchPlaceholder="E-mail ou nom de fichier…"
        filters={[{ name: "kind", label: "Type", options: Object.entries(KIND).map(([value, [label]]) => ({ value, label })) }]}
        columns={[
          { key: "user", label: "Compte" },
          { key: "kind", label: "Type" },
          { key: "file", label: "Fichier", className: "min-w-56" },
          { key: "period", label: "Mois lu" },
          { key: "createdAt", label: "Déposé", sortable: true },
        ]}
        rows={rows.map((r) => {
          const [label, variant] = KIND[r.kind];
          return {
            id: r.id,
            cells: [
              <Link key="u" href={`/admin/utilisateurs/${r.user.id}`} className="font-medium underline-offset-4 hover:underline">
                {r.user.email}
              </Link>,
              <Badge key="k" variant={variant}>{label}</Badge>,
              <span key="f" className="break-all">{r.fileName}</span>,
              <span key="p" className="whitespace-nowrap capitalize">
                {r.payslip ? fmt.month(r.payslip.periodMonth.getUTCFullYear(), r.payslip.periodMonth.getUTCMonth() + 1) : "—"}
              </span>,
              <span key="d" className="whitespace-nowrap">{fmt.dateShort(r.createdAt)} {fmt.time(r.createdAt)}</span>,
            ],
          };
        })}
      />
    </>
  );
}
