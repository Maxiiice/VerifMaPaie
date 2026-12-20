import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Markdown } from "@/components/content/markdown";
import { Article, JsonLd } from "@/components/marketing/article";
import { fmt } from "@/lib/format";
import { getPage, pageParams } from "@/lib/server/content";
import { SITE } from "@/lib/site";

export async function generateStaticParams() {
  return pageParams("GUIDE");
}

export async function generateMetadata({ params }: PageProps<"/guides/[slug]">): Promise<Metadata> {
  const page = await getPage("GUIDE", (await params).slug);
  if (!page) return { title: "Page introuvable", robots: { index: false } };
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: `/guides/${page.slug}` },
    openGraph: { type: "article", title: page.title, description: page.description },
  };
}

export default async function ContentPage({ params }: PageProps<"/guides/[slug]">) {
  const page = await getPage("GUIDE", (await params).slug);
  if (!page) notFound();
  return (
    <Article crumbs={[{ href: `/guides/${page.slug}`, label: page.title }]} title={page.title} lead={page.description} meta={`Mis à jour le ${fmt.dateLong(page.updatedAt)}`}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: page.title,
          description: page.description,
          datePublished: (page.publishedAt ?? page.createdAt).toISOString(),
          dateModified: page.updatedAt.toISOString(),
          mainEntityOfPage: `${SITE.url}/guides/${page.slug}`,
          publisher: { "@type": "Organization", name: SITE.name },
        }}
      />
      <Markdown source={page.body} className="contents" />
    </Article>
  );
}
