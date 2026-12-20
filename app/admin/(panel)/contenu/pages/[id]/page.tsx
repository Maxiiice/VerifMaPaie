import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PageEditor } from "@/components/admin/page-editor";
import { AdminHeader } from "@/components/admin/stat";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/server/dal";

export const metadata = { title: "Éditer une page" };

export default async function EditPage({ params }: PageProps<"/admin/contenu/pages/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const page = id === "nouvelle" ? null : await db.page.findUnique({ where: { id } });
  if (id !== "nouvelle" && !page) notFound();
  return (
    <>
      <Link href="/admin/contenu" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Contenu
      </Link>
      <AdminHeader title={page ? page.title : "Nouvelle page"} description="Le texte s'écrit en Markdown simple (titres ##, listes, gras, liens). Le HTML n'est pas interprété." />
      <PageEditor page={page ? { id: page.id, slug: page.slug, kind: page.kind, title: page.title, description: page.description, body: page.body, published: page.published } : null} />
    </>
  );
}
