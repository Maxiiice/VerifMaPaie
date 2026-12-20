import Link from "next/link";
import { Plus } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { fmt } from "@/lib/format";
import { requireUser } from "@/lib/server/dal";
import { listContracts } from "@/lib/server/hours";
import { CONTRACT_LABELS } from "@/lib/site";

export const metadata = { title: "Contrats" };

const STATUS = { ACTIVE: { label: "En cours", v: "ok" }, PLANNED: { label: "À venir", v: "marker" }, ENDED: { label: "Terminé", v: "unset" } } as const;

export default async function ContractsPage() {
  const user = await requireUser();
  const contracts = await listContracts(user.id);
  return (
    <>
      <PageHeader
        eyebrow="Vos emplois"
        title="Contrats"
        description="Un contrat par employeur ou agence. Chacun a son profil de paie, versionné par date d'effet."
        actions={
          <Button asChild>
            <Link href="/app/contrats/nouveau">
              <Plus aria-hidden /> Nouveau contrat
            </Link>
          </Button>
        }
      />
      {contracts.length === 0 ? (
        <EmptyState
          art="folder"
          title="Aucun contrat"
          description="Ajoutez votre contrat (ou plusieurs, si vous cumulez) pour pointer vos heures."
          action={
            <Button asChild>
              <Link href="/app/contrats/nouveau">Créer un contrat</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {contracts.map((c) => {
            const s = STATUS[c.status];
            const configured = c.profile != null;
            return (
              <li key={c.id}>
                <Link
                  href={`/app/contrats/${c.id}`}
                  className="group block h-full rounded-3xl border bg-card p-5 shadow-card transition-transform duration-300 ease-(--ease-out-soft) hover:-translate-y-0.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">{CONTRACT_LABELS[c.type]}</p>
                      <h2 className="mt-1 text-xl font-semibold">{c.label}</h2>
                    </div>
                    <Badge variant={s.v}>{s.label}</Badge>
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {c.employerName}
                    {c.clientCompany ? ` → ${c.clientCompany}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Depuis le {fmt.dateShort(c.startDate)}
                    {c.endDate ? ` jusqu'au ${fmt.dateShort(c.endDate)}` : ""} · {Number(c.weeklyHours).toLocaleString("fr-FR")} h/sem.
                  </p>
                  <p className="mt-4 text-sm font-medium">
                    {configured ? (
                      <span className="text-ok">Profil de paie paramétré</span>
                    ) : (
                      <span className="marker">Profil de paie à compléter</span>
                    )}
                  </p>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
