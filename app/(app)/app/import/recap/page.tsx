import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ImportRecap, type RecapContract } from "@/components/import/import-recap";
import { formatEuro, formatPercent } from "@/lib/format";
import type { ProfileParams } from "@/lib/payroll/profile-schema";
import { requireUser } from "@/lib/server/dal";
import { loadProposal } from "@/lib/server/import";

export const metadata = { title: "Récapitulatif de l'import" };

/** Les quelques valeurs qui parlent à l'utilisateur ; le détail complet reste dans le profil. */
function summary(p: ProfileParams): string[] {
  const out: string[] = [];
  if (p.hourlyRate != null) out.push(`Taux horaire ${formatEuro(p.hourlyRate)}`);
  if (p.monthlySalary != null) out.push(`Salaire mensuel ${formatEuro(p.monthlySalary)}`);
  if (p.ifmPercent != null) out.push(`IFM ${formatPercent(p.ifmPercent)}`);
  if (p.iccpPercent != null) out.push(`ICCP ${formatPercent(p.iccpPercent)}`);
  if (p.precarityPercent != null) out.push(`Précarité ${formatPercent(p.precarityPercent)}`);
  if (p.nightRatePercent != null) out.push(`Nuit ${formatPercent(p.nightRatePercent)}`);
  if (p.sundayRatePercent != null) out.push(`Dimanche ${formatPercent(p.sundayRatePercent)}`);
  if (p.withholdingRatePercent != null) out.push(`Prélèvement à la source ${formatPercent(p.withholdingRatePercent)}`);
  if (p.contributions.length) out.push(`${p.contributions.length} cotisation(s)`);
  if (p.bonuses.length) out.push(`${p.bonuses.length} prime(s)`);
  return out;
}

export default async function ImportRecapPage() {
  const user = await requireUser();
  const proposal = await loadProposal(user.id);
  const contracts: RecapContract[] = proposal.contracts.map((c) => ({
    key: c.key,
    type: c.type,
    label: c.label,
    employerName: c.employerName,
    clientCompany: c.clientCompany,
    startDate: c.startDate,
    endDate: c.endDate,
    weeklyHours: c.weeklyHours,
    weeklyHoursGuessed: c.weeklyHoursGuessed,
    payslipCount: c.payslipIds.length,
    sources: c.sources,
    missions: c.missions.map((m) => ({ label: m.label, startDate: m.startDate, endDate: m.endDate })),
    versions: c.versions.map((v) => ({ effectiveFrom: v.effectiveFrom, summary: summary(v.params), changes: v.changes })),
  }));
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/app/import" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Ajouter ou retirer des documents
      </Link>
      <PageHeader
        eyebrow="Démarrage rapide"
        title="Vérifiez avant de valider"
        description="Voici ce que nous avons compris de vos documents. Corrigez ce qui doit l'être : rien n'est créé avant « Valider et créer »."
      />
      {proposal.duplicates.length > 0 && (
        <p className="mb-4 rounded-2xl border bg-card px-4 py-3 text-sm">
          {proposal.duplicates.length} bulletin(s) en double pour un même mois seront écartés : {proposal.duplicates.map((d) => d.fileName).join(", ")}.
        </p>
      )}
      {proposal.unknown.length > 0 && (
        <p className="mb-4 rounded-2xl border bg-card px-4 py-3 text-sm text-muted-foreground">
          Non reconnus, ignorés : {proposal.unknown.join(", ")}.
        </p>
      )}
      {contracts.length === 0 ? (
        <p className="text-muted-foreground">
          Aucun bulletin ni contrat exploitable.{" "}
          <Link href="/app/import" className="font-semibold underline underline-offset-4">
            Déposer des documents
          </Link>
        </p>
      ) : (
        <ImportRecap contracts={contracts} />
      )}
    </div>
  );
}
