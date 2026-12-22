import Link from "next/link";
import { DataTable } from "@/components/admin/data-table";
import { AdminHeader } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { db } from "@/lib/db";
import { fmt, formatEuro } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { tableParams } from "@/lib/server/admin-table";
import { logListView } from "@/lib/server/audit";
import { requireAdmin } from "@/lib/server/dal";
import { DATA_DESCRIPTION, DataTabs } from "../tabs";

export const metadata = { title: "Bulletins (tous les comptes)" };

const STATUS = { PENDING: ["En attente", "unset"], PARSED: ["Lu", "ok"], NEEDS_REVIEW: ["À relire", "missing"], FAILED: ["Illisible", "gap"] } as const;
const ISSUE = { status: { in: ["MISMATCH", "MISSING"] } } as const satisfies Prisma.CheckFindingWhereInput;

export default async function AllPayslipsPage({ searchParams }: PageProps<"/admin/donnees/bulletins">) {
  const admin = await requireAdmin();
  const p = tableParams(await searchParams, { sorts: ["periodMonth", "createdAt"] as const, defaultSort: "createdAt", filters: ["status", "ecart", "contrat"] });
  const f = p.filters;
  const where: Prisma.PayslipWhereInput = {
    ...(p.q ? { OR: [{ user: { email: { contains: p.q } } }, { fileName: { contains: p.q } }, { contract: { employerName: { contains: p.q } } }, { contract: { label: { contains: p.q } } }] } : {}),
    ...(f.status && f.status in STATUS ? { parseStatus: f.status as keyof typeof STATUS } : {}),
    ...(f.ecart === "oui" ? { checks: { some: { findings: { some: ISSUE } } } } : f.ecart === "non" ? { checks: { none: { findings: { some: ISSUE } } } } : {}),
    ...(f.contrat === "non" ? { contractId: null } : f.contrat === "oui" ? { contractId: { not: null } } : {}),
  };
  const [total, rows] = await Promise.all([
    db.payslip.count({ where }),
    db.payslip.findMany({
      where,
      orderBy: { [p.sort]: p.dir },
      skip: p.skip,
      take: p.pageSize,
      select: {
        id: true,
        periodMonth: true,
        fileName: true,
        parseStatus: true,
        netPaid: true,
        createdAt: true,
        user: { select: { id: true, email: true, isDemo: true } },
        contract: { select: { label: true, employerName: true } },
        checks: { orderBy: { createdAt: "desc" }, take: 1, select: { score: true, _count: { select: { findings: { where: ISSUE } } } } },
      },
    }),
  ]);
  await logListView(admin, "payslips");
  return (
    <>
      <AdminHeader title="Données" description={DATA_DESCRIPTION} />
      <DataTabs current="/admin/donnees/bulletins" />
      <DataTable
        base="/admin/donnees/bulletins"
        params={p}
        total={total}
        caption="Bulletins de tous les comptes"
        searchPlaceholder="E-mail, fichier, employeur…"
        filters={[
          { name: "status", label: "Lecture", options: Object.entries(STATUS).map(([value, [label]]) => ({ value, label })) },
          { name: "ecart", label: "Écarts", options: [{ value: "oui", label: "Avec écart" }, { value: "non", label: "Sans écart" }] },
          { name: "contrat", label: "Contrat", options: [{ value: "oui", label: "Rattachés" }, { value: "non", label: "Non rattachés" }] },
        ]}
        columns={[
          { key: "user", label: "Compte" },
          { key: "periodMonth", label: "Mois", sortable: true },
          { key: "contract", label: "Contrat" },
          { key: "status", label: "Lecture" },
          { key: "net", label: "Net payé", align: "right" },
          { key: "issues", label: "Écarts", align: "right" },
          { key: "createdAt", label: "Déposé", sortable: true },
          { key: "file", label: "Fichier" },
        ]}
        rows={rows.map((r) => {
          const [label, variant] = STATUS[r.parseStatus];
          const check = r.checks[0];
          return {
            id: r.id,
            cells: [
              <Link key="u" href={`/admin/utilisateurs/${r.user.id}`} className="font-medium underline-offset-4 hover:underline">
                {r.user.email}
                {r.user.isDemo && <span className="block text-xs font-normal text-muted-foreground">démo</span>}
              </Link>,
              <span key="m" className="whitespace-nowrap capitalize">{fmt.month(r.periodMonth.getUTCFullYear(), r.periodMonth.getUTCMonth() + 1)}</span>,
              r.contract ? (
                <span key="c">
                  {r.contract.label}
                  <span className="block text-xs text-muted-foreground">{r.contract.employerName}</span>
                </span>
              ) : (
                <span key="c" className="text-muted-foreground">Non rattaché</span>
              ),
              <Badge key="s" variant={variant}>{label}</Badge>,
              <span key="n" className="figures whitespace-nowrap">{r.netPaid != null ? formatEuro(Number(r.netPaid)) : "—"}</span>,
              <span key="i" className="figures">{check ? check._count.findings : "—"}</span>,
              <span key="d" className="whitespace-nowrap">{fmt.dateShort(r.createdAt)}</span>,
              <a key="f" href={`/admin/utilisateurs/${r.user.id}/bulletins/${r.id}`} className="text-sm underline-offset-4 hover:underline" title={r.fileName}>
                Ouvrir
              </a>,
            ],
          };
        })}
      />
    </>
  );
}
