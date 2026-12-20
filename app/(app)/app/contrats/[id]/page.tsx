import Link from "next/link";
import { notFound } from "next/navigation";
import { MapPin, SlidersHorizontal, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ContractForm } from "@/components/contracts/contract-form";
import { MissionForm } from "@/components/contracts/mission-form";
import { Button } from "@/components/ui/button";
import { ConfirmAction } from "@/components/ui/confirm-action";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { CONTRACT_LABELS } from "@/lib/site";
import { deleteContractAction, deleteMissionAction } from "../actions";

export const metadata = { title: "Contrat" };

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export default async function ContractPage({ params }: PageProps<"/app/contrats/[id]">) {
  const { id } = await params;
  const user = await requireUser();
  const contract = await db.contract.findFirst({
    where: { id, userId: user.id },
    include: { missions: { orderBy: { startDate: "desc" } }, profiles: { orderBy: { effectiveFrom: "desc" } }, _count: { select: { entries: true } } },
  });
  if (!contract) notFound();

  return (
    <>
      <PageHeader
        eyebrow={CONTRACT_LABELS[contract.type]}
        title={contract.label}
        description={`${contract.employerName}${contract.clientCompany ? ` → ${contract.clientCompany}` : ""} · ${contract._count.entries} pointage(s)`}
        actions={
          <Button asChild variant="marker">
            <Link href={`/app/contrats/${contract.id}/profil`}>
              <SlidersHorizontal aria-hidden /> Profil de paie
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section aria-labelledby="edit-title" className="rounded-3xl border bg-card p-5 shadow-card sm:p-7">
          <h2 id="edit-title" className="mb-5 text-xl font-semibold">
            Informations
          </h2>
          <ContractForm
            values={{
              id: contract.id,
              type: contract.type,
              label: contract.label,
              employerName: contract.employerName,
              clientCompany: contract.clientCompany,
              startDate: iso(contract.startDate)!,
              endDate: iso(contract.endDate),
              weeklyHours: Number(contract.weeklyHours),
              holidayRegion: contract.holidayRegion,
            }}
          />
        </section>

        <div className="space-y-6">
          <section aria-labelledby="profiles-title" className="rounded-3xl border bg-card p-5 shadow-card">
            <h2 id="profiles-title" className="text-xl font-semibold">
              Versions du profil de paie
            </h2>
            {contract.profiles.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Aucun taux saisi : rien ne peut encore être contrôlé.{" "}
                <Link className="font-medium text-foreground underline decoration-marker decoration-2 underline-offset-4" href={`/app/contrats/${contract.id}/profil`}>
                  Paramétrer
                </Link>
              </p>
            ) : (
              <ol className="mt-3 space-y-2 text-sm">
                {contract.profiles.map((p) => (
                  <li key={p.id} className="flex justify-between rounded-xl bg-muted px-3 py-2">
                    <span>À partir du {fmt.dateShort(p.effectiveFrom)}</span>
                    <span className="text-muted-foreground">{p.source === "PAYSLIP" ? "depuis un bulletin" : "saisie manuelle"}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section aria-labelledby="missions-title" className="rounded-3xl border bg-card p-5 shadow-card">
            <h2 id="missions-title" className="text-xl font-semibold">
              Missions
            </h2>
            {contract.missions.length > 0 && (
              <ul className="mt-3 divide-y">
                {contract.missions.map((m) => (
                  <li key={m.id} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-medium">{m.label}</p>
                      <p className="text-muted-foreground">
                        {m.clientCompany ?? ""} {m.location && <><MapPin className="inline size-3" aria-hidden /> {m.location}</>} · {fmt.dateShort(m.startDate)}
                        {m.endDate ? ` → ${fmt.dateShort(m.endDate)}` : ""}
                      </p>
                    </div>
                    <form action={deleteMissionAction}>
                      <input type="hidden" name="id" value={m.id} />
                      <Button variant="ghost" size="icon-sm" aria-label={`Supprimer la mission ${m.label}`}>
                        <Trash2 aria-hidden />
                      </Button>
                    </form>
                  </li>
                ))}
              </ul>
            )}
            <details className="group mt-4">
              <summary className="cursor-pointer list-none rounded-xl border border-dashed px-4 py-3 text-center text-sm font-medium">Ajouter une mission</summary>
              <div className="mt-4">
                <MissionForm contractId={contract.id} />
              </div>
            </details>
          </section>

          <div className="text-right">
            <ConfirmAction
              action={deleteContractAction}
              fields={{ id: contract.id }}
              title="Supprimer ce contrat ?"
              description="Le contrat, ses missions, ses profils de paie et tous ses pointages seront définitivement supprimés."
              confirmLabel="Supprimer définitivement"
              trigger={
                <Button variant="destructive-soft" size="sm">
                  <Trash2 aria-hidden /> Supprimer ce contrat et ses pointages
                </Button>
              }
            />
          </div>
        </div>
      </div>
    </>
  );
}
