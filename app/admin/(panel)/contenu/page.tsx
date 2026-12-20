import Link from "next/link";
import { Plus } from "lucide-react";
import { ActionForm } from "@/components/forms/action-form";
import { Check, InlineAction } from "@/components/admin/check";
import { AdminHeader } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { DEFAULT_EMAIL_TEMPLATES } from "@/lib/email-templates";
import { fmt } from "@/lib/format";
import { requireAdmin } from "@/lib/server/dal";
import { deleteAnnouncementAction, deleteFaqAction, deletePageAction, saveAnnouncementAction, saveEmailTemplateAction, saveFaqAction } from "../actions";

export const metadata = { title: "Contenu" };

const KIND = { SEO: "Page SEO", BLOG: "Article", LEGAL: "Légal" } as const;
const LEVEL = { INFO: "Information", SUCCESS: "Bonne nouvelle", WARNING: "Attention" } as const;
const day = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");

function Section({ id, title, children, action }: { id: string; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="mt-10 scroll-mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 id={`${id}-title`} className="text-xl font-semibold">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function FaqFields({ item }: { item?: { id: string; question: string; answer: string; position: number; published: boolean } }) {
  const k = item?.id ?? "new";
  return (
    <>
      {item && <input type="hidden" name="id" value={item.id} />}
      <div className="grid gap-1.5">
        <Label htmlFor={`faq-q-${k}`}>Question</Label>
        <Input id={`faq-q-${k}`} name="question" defaultValue={item?.question} required maxLength={300} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`faq-a-${k}`}>Réponse</Label>
        <Textarea id={`faq-a-${k}`} name="answer" defaultValue={item?.answer} required rows={3} maxLength={5000} />
      </div>
      <div className="flex flex-wrap items-end gap-4">
        <div className="grid w-24 gap-1.5">
          <Label htmlFor={`faq-p-${k}`}>Ordre</Label>
          <Input id={`faq-p-${k}`} name="position" type="number" min={0} max={999} defaultValue={item?.position ?? 0} />
        </div>
        <Check name="published" label="Publiée" defaultChecked={item?.published ?? true} />
      </div>
    </>
  );
}

function AnnouncementFields({ a }: { a?: { id: string; title: string; body: string; level: keyof typeof LEVEL; startsAt: Date; endsAt: Date | null; active: boolean } }) {
  const k = a?.id ?? "new";
  return (
    <>
      {a && <input type="hidden" name="id" value={a.id} />}
      <div className="grid gap-1.5">
        <Label htmlFor={`an-t-${k}`}>Titre</Label>
        <Input id={`an-t-${k}`} name="title" defaultValue={a?.title} required maxLength={160} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`an-b-${k}`}>Message</Label>
        <Textarea id={`an-b-${k}`} name="body" defaultValue={a?.body} required rows={2} maxLength={600} />
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor={`an-l-${k}`}>Ton</Label>
          <select id={`an-l-${k}`} name="level" defaultValue={a?.level ?? "INFO"} className="h-10 rounded-xl border border-input bg-card px-3 text-sm">
            {Object.entries(LEVEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`an-s-${k}`}>Début</Label>
          <Input id={`an-s-${k}`} name="startsAt" type="date" required defaultValue={day(a?.startsAt ?? new Date())} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor={`an-e-${k}`}>Fin (facultatif)</Label>
          <Input id={`an-e-${k}`} name="endsAt" type="date" defaultValue={day(a?.endsAt)} />
        </div>
        <Check name="active" label="Active" defaultChecked={a?.active ?? true} />
      </div>
    </>
  );
}

export default async function ContentPage() {
  await requireAdmin();
  const [pages, faq, announcements, templates] = await Promise.all([
    db.page.findMany({ orderBy: [{ kind: "asc" }, { updatedAt: "desc" }], select: { id: true, slug: true, kind: true, title: true, published: true, updatedAt: true } }),
    db.faqItem.findMany({ orderBy: [{ position: "asc" }, { updatedAt: "desc" }] }),
    db.announcement.findMany({ orderBy: { startsAt: "desc" }, take: 30 }),
    db.emailTemplate.findMany(),
  ]);
  const custom = new Map(templates.map((t) => [t.key, t]));

  return (
    <>
      <AdminHeader title="Contenu" description="Pages SEO et articles, FAQ publique, annonces affichées dans l'application et modèles d'e-mails." />
      <nav aria-label="Sections" className="flex flex-wrap gap-2 text-sm">
        {[
          ["pages", "Pages et blog"],
          ["faq", "FAQ"],
          ["annonces", "Annonces"],
          ["emails", "E-mails"],
        ].map(([id, l]) => (
          <a key={id} href={`#${id}`} className="rounded-full border px-3 py-1 hover:bg-muted">
            {l}
          </a>
        ))}
      </nav>

      <Section
        id="pages"
        title="Pages et blog"
        action={
          <Button asChild size="sm">
            <Link href="/admin/contenu/pages/nouvelle">
              <Plus aria-hidden /> Nouvelle page
            </Link>
          </Button>
        }
      >
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full text-sm">
            <caption className="sr-only">Pages</caption>
            <thead className="bg-muted/60 text-left">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Titre</th>
                <th scope="col" className="px-3 py-2 font-medium">Adresse</th>
                <th scope="col" className="px-3 py-2 font-medium">Type</th>
                <th scope="col" className="px-3 py-2 font-medium">Mise à jour</th>
                <th scope="col" className="px-3 py-2 font-medium"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {pages.map((pg) => (
                <tr key={pg.id} className="border-t">
                  <td className="px-3 py-2">
                    <Link href={`/admin/contenu/pages/${pg.id}`} className="font-medium underline-offset-4 hover:underline">
                      {pg.title}
                    </Link>{" "}
                    {!pg.published && <Badge variant="unset">Brouillon</Badge>}
                  </td>
                  <td className="px-3 py-2 font-mono text-xs">/{pg.kind === "BLOG" ? `blog/${pg.slug}` : `guides/${pg.slug}`}</td>
                  <td className="px-3 py-2">{KIND[pg.kind]}</td>
                  <td className="px-3 py-2">{fmt.dateShort(pg.updatedAt)}</td>
                  <td className="px-3 py-2 text-right">
                    <InlineAction action={deletePageAction} fields={{ id: pg.id }} label="Supprimer" tone="danger" />
                  </td>
                </tr>
              ))}
              {pages.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                    Aucune page. Les pages publiques principales sont codées ; ajoutez ici articles et pages SEO complémentaires.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="faq" title="FAQ">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
          {faq.map((f) => (
            <details key={f.id} className="rounded-2xl border bg-card p-4">
              <summary className="cursor-pointer font-medium">
                {f.question} {!f.published && <Badge variant="unset">Masquée</Badge>}
              </summary>
              <ActionForm action={saveFaqAction} submitLabel="Enregistrer" className="mt-3">
                <FaqFields item={f} />
              </ActionForm>
              <div className="mt-2">
                <InlineAction action={deleteFaqAction} fields={{ id: f.id }} label="Supprimer cette question" tone="danger" />
              </div>
            </details>
          ))}
          <div className="rounded-2xl border border-dashed bg-card p-4">
            <h3 className="mb-2 font-semibold">Nouvelle question</h3>
            <ActionForm action={saveFaqAction} submitLabel="Ajouter" resetOnSuccess>
              <FaqFields />
            </ActionForm>
          </div>
        </div>
      </Section>

      <Section id="annonces" title="Annonces in-app">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
          {announcements.map((a) => (
            <details key={a.id} className="rounded-2xl border bg-card p-4">
              <summary className="cursor-pointer font-medium">
                {a.title} <Badge variant={a.active ? "ok" : "unset"}>{a.active ? "Active" : "Inactive"}</Badge>
                <span className="block text-xs font-normal text-muted-foreground">
                  du {fmt.dateShort(a.startsAt)}
                  {a.endsAt ? ` au ${fmt.dateShort(a.endsAt)}` : ", sans fin"}
                </span>
              </summary>
              <ActionForm action={saveAnnouncementAction} submitLabel="Enregistrer" className="mt-3">
                <AnnouncementFields a={a} />
              </ActionForm>
              <div className="mt-2">
                <InlineAction action={deleteAnnouncementAction} fields={{ id: a.id }} label="Supprimer cette annonce" tone="danger" />
              </div>
            </details>
          ))}
          <div className="rounded-2xl border border-dashed bg-card p-4">
            <h3 className="mb-2 font-semibold">Nouvelle annonce</h3>
            <ActionForm action={saveAnnouncementAction} submitLabel="Publier" resetOnSuccess>
              <AnnouncementFields />
            </ActionForm>
          </div>
        </div>
      </Section>

      <Section id="emails" title="Modèles d'e-mails">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
          {Object.entries(DEFAULT_EMAIL_TEMPLATES).map(([key, def]) => {
            const t = custom.get(key);
            return (
              <details key={key} className="rounded-2xl border bg-card p-4">
                <summary className="cursor-pointer font-medium">
                  <code className="text-sm">{key}</code> {t ? <Badge variant="marker">Personnalisé</Badge> : <Badge variant="outline">Par défaut</Badge>}
                </summary>
                <ActionForm action={saveEmailTemplateAction} submitLabel="Enregistrer" className="mt-3">
                  <input type="hidden" name="key" value={key} />
                  <div className="grid gap-1.5">
                    <Label htmlFor={`em-s-${key}`}>Objet</Label>
                    <Input id={`em-s-${key}`} name="subject" defaultValue={t?.subject ?? def.subject} required maxLength={200} />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`em-b-${key}`}>Texte</Label>
                    <Textarea id={`em-b-${key}`} name="body" defaultValue={t?.body ?? def.body} required rows={7} maxLength={10_000} />
                    <p className="text-xs text-muted-foreground">Variables : {def.vars.map((v) => `{{${v}}}`).join(", ") || "aucune"}</p>
                  </div>
                </ActionForm>
              </details>
            );
          })}
        </div>
      </Section>
    </>
  );
}
