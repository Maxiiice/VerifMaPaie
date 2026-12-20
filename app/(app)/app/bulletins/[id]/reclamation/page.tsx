import Link from "next/link";
import { notFound } from "next/navigation";
import { FileDown } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { fmt, formatEuro } from "@/lib/format";
import { claimItems } from "@/lib/payslip/claim";
import { requireUser } from "@/lib/server/dal";

export const metadata = { title: "Courrier de réclamation" };

export default async function ClaimPage({ params }: PageProps<"/app/bulletins/[id]/reclamation">) {
  const { id } = await params;
  const user = await requireUser();
  const p = await db.payslip.findFirst({
    where: { id, userId: user.id },
    include: { contract: true, checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: true } } },
  });
  if (!p) notFound();
  const findings = (p.checks[0]?.findings ?? []).map((f) => ({ ...f, expected: f.expected?.toNumber() ?? null, actual: f.actual?.toNumber() ?? null }));
  const { items, total } = claimItems(findings);
  const month = fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        eyebrow={`Bulletin de ${month}`}
        title="Courrier de réclamation"
        description="Un courrier prêt à envoyer, pré-rempli avec les écarts détectés. Vos coordonnées servent uniquement à générer le PDF : elles ne sont pas enregistrées."
      />
      {items.length === 0 ? (
        <p className="rounded-2xl bg-ok-soft px-4 py-3 text-sm text-ok">
          Aucun écart en votre défaveur n&apos;a été détecté sur ce bulletin.{" "}
          <Link href={`/app/bulletins/${p.id}`} className="underline underline-offset-4">
            Retour au contrôle
          </Link>
        </p>
      ) : (
        <>
          <section aria-labelledby="claim-items" className="mb-6 rounded-3xl border bg-card p-5 shadow-card">
            <h2 id="claim-items" className="font-semibold">
              Éléments repris dans le courrier
            </h2>
            <ul className="mt-3 grid gap-2 text-sm">
              {items.map((i) => (
                <li key={i.label} className="flex justify-between gap-3">
                  <span>{i.label}</span>
                  <span className="figures font-medium">{i.loss == null ? "heures" : formatEuro(i.loss)}</span>
                </li>
              ))}
            </ul>
            {total > 0 && (
              <p className="mt-3 flex justify-between border-t pt-3 font-semibold">
                <span>Montant estimé (brut)</span>
                <span className="figures marker">{formatEuro(total)}</span>
              </p>
            )}
          </section>
          <form method="post" action={`/app/bulletins/${p.id}/reclamation/pdf`} className="grid gap-5 rounded-3xl border bg-card p-5 shadow-card">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="senderName" label="Vos nom et prénom">
                <Input name="senderName" defaultValue={user.name ?? ""} required maxLength={120} autoComplete="name" />
              </Field>
              <Field id="city" label="Ville (« Fait à … »)">
                <Input name="city" maxLength={80} autoComplete="address-level2" />
              </Field>
            </div>
            <Field id="senderAddress" label="Votre adresse">
              <Textarea name="senderAddress" rows={2} maxLength={300} autoComplete="street-address" />
            </Field>
            <Field id="recipient" label="Destinataire" hint="Service paie ou ressources humaines, agence d'intérim…">
              <Input name="recipient" defaultValue={p.contract ? `${p.contract.employerName} — Service paie` : ""} required maxLength={160} />
            </Field>
            <Field id="recipientAddress" label="Adresse du destinataire">
              <Textarea name="recipientAddress" rows={2} maxLength={300} />
            </Field>
            <Field id="remarks" label="Précisions (facultatif)">
              <Textarea name="remarks" rows={3} maxLength={1500} />
            </Field>
            <Button type="submit" size="lg" variant="marker">
              <FileDown aria-hidden /> Télécharger le courrier (PDF)
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
