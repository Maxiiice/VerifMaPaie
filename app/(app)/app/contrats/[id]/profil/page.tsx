import { notFound } from "next/navigation";
import { TriangleAlert, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ProfileEditor } from "@/components/payroll/profile-editor";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { fmt, formatNumber } from "@/lib/format";
import { diffParams } from "@/lib/payroll/diff";
import { readProfileParams } from "@/lib/payroll/profile-schema";
import { requireUser } from "@/lib/server/dal";
import { prefillFromPayslip } from "@/lib/server/prefill";
import { CONTRACT_LABELS } from "@/lib/site";
import { todayKey } from "@/lib/time/tz";
import { deleteProfileVersionAction } from "./actions";

export const metadata = { title: "Profil de paie" };

export default async function ProfilePage({ params, searchParams }: PageProps<"/app/contrats/[id]/profil">) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireUser();
  const contract = await db.contract.findFirst({ where: { id, userId: user.id }, include: { profiles: { orderBy: { effectiveFrom: "desc" } } } });
  if (!contract) notFound();

  const latest = contract.profiles[0];
  const previous = contract.profiles[1];
  const fromPayslip = typeof sp.bulletin === "string" ? await prefillFromPayslip(user.id, sp.bulletin, readProfileParams(latest?.params)) : null;

  const initial = fromPayslip?.params ?? readProfileParams(latest?.params);
  const changes = fromPayslip ? diffParams(readProfileParams(latest?.params), fromPayslip.params) : latest && previous ? diffParams(readProfileParams(previous.params), readProfileParams(latest.params)) : [];
  const defaultEffectiveFrom = fromPayslip?.effectiveFrom ?? (latest ? latest.effectiveFrom.toISOString().slice(0, 10) : contract.startDate.toISOString().slice(0, 10) || todayKey());

  return (
    <>
      <PageHeader
        eyebrow={`${CONTRACT_LABELS[contract.type]} · ${contract.label}`}
        title="Profil de paie"
        description="Les taux viennent de votre bulletin, jamais d'une valeur par défaut. Un champ vide n'est pas contrôlé."
      />

      {fromPayslip && (
        <p className="mb-6 rounded-2xl border border-ok/30 bg-ok-soft px-4 py-3 text-sm">
          <strong>Prérempli depuis votre bulletin.</strong> Vérifiez chaque valeur puis validez : rien n&apos;est enregistré tant que vous n&apos;avez pas cliqué sur « Valider ce profil ».
        </p>
      )}

      {changes.length > 0 && (
        <section aria-labelledby="changes-title" className="mb-6 rounded-3xl border border-missing/40 bg-missing-soft p-5">
          <h2 id="changes-title" className="flex items-center gap-2 text-lg font-semibold">
            <TriangleAlert className="size-5 text-missing" aria-hidden /> {fromPayslip ? "Taux différents de votre profil actuel" : "Taux modifiés depuis la version précédente"}
          </h2>
          <ul className="mt-3 grid gap-1 text-sm">
            {changes.map((c) => (
              <li key={c.key} className="flex justify-between gap-4">
                <span>{c.label}</span>
                <span className="figures">
                  {formatNumber(c.before, "auto")} → <strong>{formatNumber(c.after, "auto")}</strong>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
        <ProfileEditor
          contractId={contract.id}
          contractType={contract.type}
          initial={initial}
          defaultEffectiveFrom={defaultEffectiveFrom}
          sourcePayslipId={fromPayslip ? (sp.bulletin as string) : undefined}
          changedKeys={changes.map((c) => c.key)}
        />
        <aside aria-label="Versions" className="h-fit rounded-3xl border bg-card p-5 shadow-card xl:sticky xl:top-8">
          <h2 className="text-lg font-semibold">Versions</h2>
          {contract.profiles.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Aucune version enregistrée.</p>
          ) : (
            <ol className="mt-3 space-y-2">
              {contract.profiles.map((v) => (
                <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl bg-muted px-3 py-2 text-sm">
                  <span>
                    Dès le {fmt.dateShort(v.effectiveFrom)}
                    <span className="block text-xs text-muted-foreground">{v.source === "PAYSLIP" ? "depuis un bulletin" : "manuel"}</span>
                  </span>
                  <form action={deleteProfileVersionAction}>
                    <input type="hidden" name="id" value={v.id} />
                    <Button variant="ghost" size="icon-sm" aria-label={`Supprimer la version du ${fmt.dateShort(v.effectiveFrom)}`}>
                      <Trash2 aria-hidden />
                    </Button>
                  </form>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </div>
    </>
  );
}
