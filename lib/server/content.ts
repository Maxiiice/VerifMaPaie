import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/lib/db";

/**
 * Contenu public géré depuis /admin/contenu, mis en cache (tag « content »).
 * Les actions d'administration appellent updateTag("content") après chaque modification.
 */
export const CONTENT_TAG = "content";

export const DEFAULT_FAQ = [
  {
    question: "VérifMaPaie connaît-il les taux légaux ?",
    answer:
      "Non, volontairement. Les taux (taux horaire, majorations, cotisations, indemnités) dépendent de votre contrat, de votre convention collective et changent dans le temps. VérifMaPaie utilise ceux que vous lisez sur votre bulletin ou dans votre contrat. Une valeur laissée vide n'est simplement pas contrôlée.",
  },
  {
    question: "Est-ce que ça remplace un expert paie ?",
    answer:
      "Non. C'est un outil d'aide qui repère des incohérences : un calcul qui ne tombe pas juste, des heures pointées mais pas payées, une majoration qui change. En cas de doute, parlez-en à votre employeur, à votre agence, aux représentants du personnel ou à un professionnel.",
  },
  {
    question: "Le pointage marche-t-il sans réseau ?",
    answer:
      "Oui. Installez l'application sur votre écran d'accueil : « Je commence » et « Je termine » fonctionnent hors ligne, et tout se synchronise au retour de la connexion.",
  },
  {
    question: "Qui peut voir mes bulletins ?",
    answer:
      "Vous. Les fichiers sont chiffrés. Un administrateur ne peut les consulter que pour un motif précis (support, demande de votre part) ; chaque accès est inscrit dans un journal qui ne peut pas être modifié, et figure dans l'export de vos données.",
  },
  {
    question: "Comment supprimer mon compte ?",
    answer: "Dans Mon compte : un bouton exporte toutes vos données, un autre supprime définitivement le compte, les pointages et les bulletins.",
  },
];

export async function getFaq() {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("hours");
  const rows = await db.faqItem.findMany({ where: { published: true }, orderBy: [{ position: "asc" }, { updatedAt: "desc" }], select: { id: true, question: true, answer: true } }).catch(() => []);
  return rows.length ? rows : DEFAULT_FAQ.map((f, i) => ({ id: `d${i}`, ...f }));
}

export async function listPages(kind: "SEO" | "BLOG" | "LEGAL") {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("hours");
  return db.page
    .findMany({ where: { published: true, kind }, orderBy: { publishedAt: "desc" }, select: { slug: true, title: true, description: true, publishedAt: true, updatedAt: true } })
    .catch(() => []);
}

export async function getPage(kind: "BLOG" | "GUIDE", slug: string) {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("hours");
  return db.page
    .findFirst({ where: { slug, published: true, kind: kind === "BLOG" ? "BLOG" : { in: ["SEO", "LEGAL"] } } })
    .catch(() => null);
}

/** Paramètres à prégénérer ; Cache Components exige au moins une entrée. */
export async function pageParams(kind: "BLOG" | "GUIDE") {
  const rows = kind === "BLOG" ? await listPages("BLOG") : [...(await listPages("SEO")), ...(await listPages("LEGAL"))];
  return rows.length ? rows.map((r) => ({ slug: r.slug })) : [{ slug: "aucune-page" }];
}
