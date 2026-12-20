import Link from "next/link";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SITE } from "@/lib/site";

/** Données structurées schema.org, sérialisées sans possibilité de sortir de la balise script. */
export function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

/** Gabarit des pages éditoriales : fil d'Ariane, titre, chapeau, corps, appel à l'action et avertissement. */
export function Article({
  crumbs,
  title,
  lead,
  children,
  cta = true,
  meta,
}: {
  crumbs: { href: string; label: string }[];
  title: React.ReactNode;
  lead?: React.ReactNode;
  children: React.ReactNode;
  cta?: boolean;
  meta?: React.ReactNode;
}) {
  return (
    <article className="mx-auto max-w-3xl px-4 pt-8 pb-8 sm:px-6 md:pt-14">
      <nav aria-label="Fil d'Ariane" className="mb-6 text-sm text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
          <li>
            <Link href="/" className="hover:text-foreground">
              Accueil
            </Link>
          </li>
          {crumbs.map((c, i) => (
            <li key={c.href} className="flex items-center gap-1">
              <ChevronRight className="size-3.5" aria-hidden />
              {i === crumbs.length - 1 ? (
                <span aria-current="page">{c.label}</span>
              ) : (
                <Link href={c.href} className="hover:text-foreground">
                  {c.label}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </nav>
      <h1 className="text-4xl leading-[1.05] font-semibold [overflow-wrap:anywhere] sm:text-5xl">{title}</h1>
      {meta && <p className="mt-3 text-sm text-muted-foreground">{meta}</p>}
      {lead && <p className="mt-5 text-xl text-muted-foreground">{lead}</p>}
      <div className="prose-app mt-10">{children}</div>
      {cta && (
        <aside className="mt-14 rounded-[2rem] bg-ink p-7 text-paper sm:p-10 dark:bg-card dark:text-foreground">
          <p className="text-2xl font-semibold sm:text-3xl">Vérifiez votre propre bulletin.</p>
          <p className="mt-2 max-w-xl opacity-80">Gratuit, sans carte bancaire. Vos taux, vos heures, un verdict ligne par ligne.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild size="lg" variant="marker">
              <Link href="/inscription">
                Créer mon espace <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="ghost" className="text-inherit hover:bg-white/10">
              <Link href="/demo">Voir la démo</Link>
            </Button>
          </div>
        </aside>
      )}
      <p className="mt-8 text-sm text-muted-foreground">{SITE.disclaimer}</p>
    </article>
  );
}
