import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Eye, FileText, Mail, RefreshCw, SlidersHorizontal, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { CorrectionEditor } from "@/components/payslips/correction-editor";
import { FindingsList, ScoreDial, type FindingView } from "@/components/payslips/findings";
import { ToleranceForm } from "@/components/payslips/tolerance-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { SubmitButton } from "@/components/ui/submit-button";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import type { FindingStatus } from "@/lib/payslip/check";
import { contractsForForms } from "@/lib/server/contracts-for-forms";
import { requireUser } from "@/lib/server/dal";
import { payslipTotals, toCheckLines } from "@/lib/server/payslips";
import { SITE } from "@/lib/site";
import { deletePayslipAction, recheckAction } from "../actions";

export const metadata = { title: "Bulletin" };

const METHOD = { PDF_TEXT: "texte du PDF", OCR: "reconnaissance de caractères (OCR)", MANUAL: "saisie manuelle" } as const;

export default async function PayslipPage({ params }: PageProps<"/app/bulletins/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const p = await db.payslip.findFirst({
    where: { id, userId: user.id },
    include: {
      lines: true,
      contract: { select: { id: true, label: true } },
      checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: true } },
    },
  });
  if (!p) notFound();
  const contracts = await contractsForForms(user.id, true);
  const check = p.checks[0];
  const findings: FindingView[] = (check?.findings ?? []).map((f) => ({
    id: f.id,
    code: f.code,
    status: f.status,
    label: f.label,
    expected: f.expected?.toNumber() ?? null,
    actual: f.actual?.toNumber() ?? null,
    explanation: f.explanation,
  }));
  const counts = findings.reduce<Record<FindingStatus, number>>((acc, f) => ({ ...acc, [f.status]: acc[f.status] + 1 }), { OK: 0, MISMATCH: 0, MISSING: 0, UNCONFIGURED: 0 });
  const year = p.periodMonth.getUTCFullYear();
  const month = p.periodMonth.getUTCMonth() + 1;
  const totals = payslipTotals(p);
  const lines = toCheckLines(p.lines);

  return (
    <>
      <PageHeader
        eyebrow={p.contract ? `Bulletin · ${p.contract.label}` : "Bulletin · sans contrat"}
        title={<span className="capitalize">{fmt.month(year, month)}</span>}
        description={p.parseMethod ? `Lu par ${METHOD[p.parseMethod]}${p.reviewedAt ? ", corrigé par vous" : ""}.` : undefined}
        actions={
          <>
            <Button asChild variant="outline" size="sm">
              <a href={`/app/bulletins/${p.id}/fichier`} target="_blank" rel="noopener">
                <Eye aria-hidden /> Original
              </a>
            </Button>
            {counts.MISMATCH + counts.MISSING > 0 && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/app/bulletins/${p.id}/reclamation`}>
                  <Mail aria-hidden /> Réclamation
                </Link>
              </Button>
            )}
            {check && (
              <Button asChild size="sm">
                <a href={`/app/bulletins/${p.id}/rapport`} download>
                  <Download aria-hidden /> Rapport PDF
                </a>
              </Button>
            )}
          </>
        }
      />

      {p.parseError && (
        <p role="alert" className="mb-6 rounded-2xl bg-gap-soft px-4 py-3 text-sm font-medium text-gap">
          {p.parseError}
        </p>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section aria-labelledby="result-title" className="min-w-0 rounded-3xl border bg-card p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 id="result-title" className="text-2xl font-semibold">
                Résultat du contrôle
              </h2>
              <p className="mt-1 max-w-prose text-sm text-muted-foreground">{check?.summary ?? "Pas encore contrôlé."}</p>
            </div>
            <form action={recheckAction}>
              <input type="hidden" name="id" value={p.id} />
              <SubmitButton variant="ghost" size="sm" pendingLabel="Contrôle…">
                <RefreshCw aria-hidden /> Relancer
              </SubmitButton>
            </form>
          </div>
          <div className="mt-5">
            <ScoreDial score={check && check.score >= 0 ? check.score : null} counts={counts} />
          </div>
          {!p.contract && (
            <p className="mt-5 rounded-2xl bg-unset-soft px-4 py-3 text-sm text-unset">
              Rattachez ce bulletin à un contrat (dans la correction ci-dessous) pour le comparer à vos heures pointées et à votre profil de paie.
            </p>
          )}
          <div className="mt-6">
            {findings.length ? <FindingsList findings={findings} /> : <p className="text-sm text-muted-foreground">Aucun contrôle possible pour l&apos;instant.</p>}
          </div>
          <p className="mt-6 text-xs text-muted-foreground">{SITE.disclaimer}</p>
        </section>

        <aside className="grid h-fit gap-4 xl:sticky xl:top-8">
          <div className="rounded-3xl border bg-card p-5 shadow-card">
            <ToleranceForm payslipId={p.id} toleranceCents={check?.toleranceCents ?? user.toleranceCents} />
          </div>
          {p.contract && lines.length > 0 && (
            <div className="rounded-3xl border bg-card p-5 shadow-card">
              <h2 className="flex items-center gap-2 font-semibold">
                <SlidersHorizontal className="size-4" aria-hidden /> Profil de paie
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">Reprenez les taux de ce bulletin dans le profil du contrat. Vous validerez chaque valeur avant l&apos;enregistrement.</p>
              <Button asChild variant="marker" className="mt-3 w-full">
                <Link href={`/app/contrats/${p.contract.id}/profil?bulletin=${p.id}`}>Utiliser ces taux pour mon profil</Link>
              </Button>
            </div>
          )}
          <div className="rounded-3xl border bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-semibold">
              <FileText className="size-4" aria-hidden /> {p.fileName}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Envoyé le {fmt.dateShort(p.createdAt)} · {(p.fileSize / 1024).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} Ko · chiffré
            </p>
            <ConfirmAction
              action={deletePayslipAction}
              fields={{ id: p.id }}
              title="Supprimer ce bulletin ?"
              description="Le fichier chiffré, les lignes lues et les rapports de contrôle seront définitivement effacés."
              confirmLabel="Supprimer"
              trigger={
                <Button variant="destructive-soft" size="sm" className="mt-3">
                  <Trash2 aria-hidden /> Supprimer
                </Button>
              }
            />
          </div>
        </aside>
      </div>

      <section aria-labelledby="lines-title" className="mt-8 rounded-3xl border bg-card p-5 shadow-card sm:p-6">
        <h2 id="lines-title" className="text-2xl font-semibold">
          Lignes lues sur le bulletin
        </h2>
        <p className="mt-1 mb-5 max-w-prose text-sm text-muted-foreground">
          Corrigez ce qui a été mal lu et indiquez la nature des lignes non reconnues (en orange) : le contrôle est relancé à l&apos;enregistrement.
        </p>
        <CorrectionEditor
          key={`${p.id}-${p.reviewedAt?.getTime() ?? 0}-${p.lines.length}`}
          payslipId={p.id}
          initialLines={lines.map((l) => ({ rawLabel: l.rawLabel, code: l.code, base: l.base, rate: l.rate, amount: l.amount, employerRate: l.employerRate, employerAmount: l.employerAmount }))}
          initialTotals={{ gross: totals.gross, netBeforeTax: totals.netBeforeTax, withholding: totals.withholding, netPaid: totals.netPaid, hoursPaid: totals.hoursPaid }}
          contracts={contracts.map((c) => ({ id: c.id, label: c.label }))}
          contractId={p.contractId}
          month={`${year}-${String(month).padStart(2, "0")}`}
        />
      </section>
    </>
  );
}
