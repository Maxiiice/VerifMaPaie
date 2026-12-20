import Link from "next/link";
import { Article } from "@/components/marketing/article";
import { EmptyState } from "@/components/app/empty-state";
import { fmt } from "@/lib/format";
import { listPages } from "@/lib/server/content";

export const metadata = {
  title: "Blog",
  description: "Comprendre sa fiche de paie, ses heures supplémentaires, ses indemnités : articles pratiques pour salariés et intérimaires.",
  alternates: { canonical: "/blog" },
};

export default async function BlogPage() {
  const posts = await listPages("BLOG");
  return (
    <Article crumbs={[{ href: "/blog", label: "Blog" }]} title="Blog" lead="Des articles pratiques pour lire sa paie sans se perdre." cta={posts.length > 0}>
      {posts.length === 0 ? (
        <EmptyState art="folder" title="Bientôt des articles" description="En attendant, nos guides expliquent comment vérifier une fiche de paie et compter ses heures d'intérim." />
      ) : (
        <ul className="not-prose grid gap-4">
          {posts.map((p) => (
            <li key={p.slug}>
              <Link href={`/blog/${p.slug}`} className="block rounded-3xl border bg-card p-6 transition-transform hover:-translate-y-0.5">
                <p className="text-sm text-muted-foreground">{p.publishedAt ? fmt.dateLong(p.publishedAt) : ""}</p>
                <h2 className="mt-1 text-2xl font-semibold">{p.title}</h2>
                <p className="mt-2 text-muted-foreground">{p.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Article>
  );
}
