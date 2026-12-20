import type { MetadataRoute } from "next";
import { listPages } from "@/lib/server/content";
import { SITE } from "@/lib/site";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fixed = [
    { path: "/", priority: 1 },
    { path: "/verifier-fiche-de-paie", priority: 0.9 },
    { path: "/calcul-heures-interim", priority: 0.9 },
    { path: "/simulateur-brut-net", priority: 0.8 },
    { path: "/faq", priority: 0.6 },
    { path: "/blog", priority: 0.6 },
    { path: "/demo", priority: 0.5 },
    { path: "/confidentialite", priority: 0.3 },
    { path: "/mentions-legales", priority: 0.2 },
  ];
  const [blog, seo, legal] = await Promise.all([listPages("BLOG"), listPages("SEO"), listPages("LEGAL")]);
  return [
    ...fixed.map((f) => ({ url: `${SITE.url}${f.path}`, priority: f.priority, changeFrequency: "monthly" as const })),
    ...blog.map((p) => ({ url: `${SITE.url}/blog/${p.slug}`, lastModified: p.updatedAt, priority: 0.6 })),
    ...[...seo, ...legal].map((p) => ({ url: `${SITE.url}/guides/${p.slug}`, lastModified: p.updatedAt, priority: 0.7 })),
  ];
}
