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
import { CONTRACT_LABELS } from "@/lib/site";
import { DATA_DESCRIPTION, DataTabs } from "../tabs";

export const metadata = { title: "Contrats (tous les comptes)" };

const STATUS = { PLANNED: ["À venir", "unset"], ACTIVE: ["En cours", "ok"], ENDED: ["Terminé", "secondary"] } as const;

export default async function AllContractsPage({ searchParams }: PageProps<"/admin/donnees/contrats">) {
  const admin = await requireAdmin();
  const p = tableParams(await searchParams, { sorts: ["startDate", "createdAt"] as const, defaultSort: "createdAt", filters: ["type", "status"] });
  const f = p.filters;
  const where: Prisma.ContractWhereInput = {
    ...(p.q ? { OR: [{ user: { email: { contains: p.q } } }, { label: { contains: p.q } }, { employerName: { contains: p.q } }, { clientCompany: { contains: p.q } }] } : {}),
    ...(f.type && f.type in CONTRACT_LABELS ? { type: f.type as keyof typeof CONTRACT_LABELS } : {}),
    ...(f.status && f.status in STATUS ? { status: f.status as keyof typeof STATUS } : {}),
  };
  const [total, rows] = await Promise.all([
    db.contract.count({ where }),
    db.contract.findMany({
      where,
      orderBy: { [p.sort]: p.dir },
      skip: p.skip,
      take: p.pageSize,
      select: {
        id: true,
        type: true,
        label: true,
        employerName: true,
        clientCompany: true,
        startDate: true,
        endDate: true,
        weeklyHours: true,
        status: true,
        user: { select: { id: true, email: true } },
        _count: { select: { profiles: true, missions: true, payslips: true, entries: true } },
      },
    }),
  ]);
  await logListView(admin, "contracts");
  return (
    <>
      <AdminHeader title="Données" description={DATA_DESCRIPTION} />
      <DataTabs current="/admin/donnees/contrats" />
      <DataTable
        base="/admin/donnees/contrats"
        params={p}
        total={total}
        caption="Contrats de tous les comptes"
        searchPlaceholder="E-mail, contrat, employeur, entreprise utilisatrice…"
        filters={[
          { name: "type", label: "Type", options: Object.entries(CONTRACT_LABELS).map(([value, label]) => ({ value, label })) },
          { name: "status", label: "Statut", options: Object.entries(STATUS).map(([value, [label]]) => ({ value, label })) },
        ]}
        columns={[
          { key: "user", label: "Compte" },
          { key: "label", label: "Contrat", className: "min-w-56" },
          { key: "type", label: "Type" },
          { key: "startDate", label: "Période", sortable: true },
          { key: "hours", label: "h / sem.", align: "right" },
          { key: "profiles", label: "Profils", align: "right" },
          { key: "missions", label: "Missions", align: "right" },
          { key: "payslips", label: "Bulletins", align: "right" },
          { key: "entries", label: "Pointages", align: "right" },
        ]}
        rows={rows.map((r) => {
          const [label, variant] = STATUS[r.status];
          return {
            id: r.id,
            cells: [
              <Link key="u" href={`/admin/utilisateurs/${r.user.id}`} className="font-medium underline-offset-4 hover:underline">
                {r.user.email}
              </Link>,
              <span key="l">
                {r.label}
                <span className="block text-xs text-muted-foreground">
                  {r.employerName}
                  {r.clientCompany ? ` · ${r.clientCompany}` : ""}
                </span>
              </span>,
              <span key="t" className="flex flex-wrap gap-1">
                <Badge variant="outline">{CONTRACT_LABELS[r.type]}</Badge>
                <Badge variant={variant}>{label}</Badge>
              </span>,
              <span key="p" className="whitespace-nowrap">
                {fmt.dateShort(r.startDate)} → {r.endDate ? fmt.dateShort(r.endDate) : "…"}
              </span>,
              <span key="h" className="figures">{Number(r.weeklyHours).toLocaleString("fr-FR")}</span>,
              <span key="pr" className="figures">{r._count.profiles}</span>,
              <span key="m" className="figures">{r._count.missions}</span>,
              <span key="b" className="figures">{r._count.payslips}</span>,
              <span key="e" className="figures">{r._count.entries}</span>,
            ],
          };
        })}
      />
    </>
  );
}
