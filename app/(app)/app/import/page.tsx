import Link from "next/link";
import { ArrowRight, X } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ImportUploader } from "@/components/import/import-uploader";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/server/dal";
import { listImportDocs } from "@/lib/server/import";
import { removeImportDocAction } from "./actions";

export const metadata = { title: "Importer mes documents" };

const KIND = { PAYSLIP: "Bulletin", CONTRACT: "Contrat", UNKNOWN: "Ignoré" } as const;

export default async function ImportPage() {
  const user = await requireUser();
  const docs = await listImportDocs(user.id);
  const usable = docs.filter((d) => d.kind !== "UNKNOWN").length;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        eyebrow="Démarrage rapide"
        title="Importer mes bulletins et contrats"
        description="Déposez d'un coup les bulletins et contrats des mois passés. VérifMaPaie crée vos contrats et remplit vos profils de paie mois par mois. Rien n'est enregistré avant votre validation du récapitulatif."
      />
      <ImportUploader />

      {docs.length > 0 && (
        <section aria-labelledby="docs-title" className="mt-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 id="docs-title" className="text-lg font-semibold">
              Documents reçus ({docs.length})
            </h2>
            {usable > 0 && (
              <Link href="/app/import/recap" className={buttonVariants({ size: "lg" })}>
                Voir le récapitulatif <ArrowRight aria-hidden />
              </Link>
            )}
          </div>
          <ul className="grid gap-1.5 text-sm">
            {docs.map((d) => (
              <li key={d.id} className="flex items-center gap-3 rounded-xl border bg-card px-3 py-2">
                <span className="w-16 shrink-0 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{KIND[d.kind]}</span>
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="font-medium">{d.fileName}</span>
                  <span className="block text-muted-foreground">{d.detail}</span>
                </span>
                <form action={removeImportDocAction}>
                  <input type="hidden" name="id" value={d.id} />
                  <button type="submit" className="grid size-9 place-items-center rounded-full hover:bg-muted" aria-label={`Retirer ${d.fileName}`}>
                    <X className="size-4" aria-hidden />
                  </button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p className="mt-8 text-sm text-muted-foreground">
        Les bulletins sont chiffrés comme les autres. Des contrats, seuls les éléments utiles sont gardés (employeur, dates, durée, taux) ; le fichier
        n&apos;est pas conservé.
      </p>
    </div>
  );
}
