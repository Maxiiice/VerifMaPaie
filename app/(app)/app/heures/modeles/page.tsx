import { Trash2 } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { TemplateForm } from "@/components/hours/template-form";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { ENTRY_KIND_LABELS } from "@/lib/site";
import { deleteTemplateAction } from "../actions";

export const metadata = { title: "Modèles récurrents" };

const DAYS = ["", "lun", "mar", "mer", "jeu", "ven", "sam", "dim"];

export default async function TemplatesPage() {
  const user = await requireUser();
  const [contracts, templates] = await Promise.all([
    db.contract.findMany({ where: { userId: user.id, status: { not: "ENDED" } }, select: { id: true, label: true } }),
    db.shiftTemplate.findMany({ where: { userId: user.id }, include: { contract: { select: { label: true } } }, orderBy: { name: "asc" } }),
  ]);
  return (
    <>
      <PageHeader eyebrow="Heures" title="Modèles récurrents" description="Vos horaires habituels, à appliquer d'un geste sur une semaine depuis le calendrier." />
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        <section aria-label="Nouveau modèle" className="rounded-3xl border bg-card p-5 shadow-card sm:p-6">
          {contracts.length ? <TemplateForm contracts={contracts} /> : <p className="text-sm text-muted-foreground">Créez d&apos;abord un contrat.</p>}
        </section>
        <section aria-label="Mes modèles">
          {templates.length === 0 ? (
            <EmptyState art="clock" title="Aucun modèle" description="Créez « Équipe du matin » ou « Nuit du week-end » pour ne plus tout ressaisir." />
          ) : (
            <ul className="space-y-3">
              {templates.map((t) => (
                <li key={t.id} className="flex items-center gap-3 rounded-3xl border bg-card p-4 shadow-card">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-sm text-muted-foreground">
                      <span className="figures">
                        {t.startTime}–{t.endTime}
                      </span>{" "}
                      · pause {t.breakMinutes} min · {(t.weekdays as number[]).map((d) => DAYS[d]).join(", ")} · {ENTRY_KIND_LABELS[t.kind]} · {t.contract.label}
                    </p>
                  </div>
                  <form action={deleteTemplateAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <Button variant="ghost" size="icon-sm" aria-label={`Supprimer le modèle ${t.name}`}>
                      <Trash2 aria-hidden />
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
