"use client";

import { useActionState, useState } from "react";
import { savePageAction } from "@/app/admin/(panel)/actions";
import { Markdown } from "@/components/content/markdown";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { SubmitButton } from "@/components/ui/submit-button";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/validation/auth";

type PageData = { id: string; slug: string; kind: "SEO" | "BLOG" | "LEGAL"; title: string; description: string; body: string; published: boolean };

export function PageEditor({ page }: { page: PageData | null }) {
  const [state, action] = useActionState<FormState, FormData>(savePageAction, {});
  const [body, setBody] = useState(page?.body ?? "");
  const [preview, setPreview] = useState(false);
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="grid max-w-5xl gap-4">
      <FormAlert>{state.error}</FormAlert>
      {page && <input type="hidden" name="id" value={page.id} />}
      <div className="grid gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Field id="pg-title" label="Titre" errors={e.title}>
          <Input name="title" defaultValue={page?.title} required maxLength={200} />
        </Field>
        <Field id="pg-kind" label="Type" errors={e.kind}>
          <select name="kind" defaultValue={page?.kind ?? "BLOG"} className="h-11 rounded-xl border border-input bg-card px-3 text-sm">
            <option value="BLOG">Article de blog (/blog/…)</option>
            <option value="SEO">Page SEO (/guides/…)</option>
            <option value="LEGAL">Page légale (/guides/…)</option>
          </select>
        </Field>
      </div>
      <Field id="pg-slug" label="Adresse" hint="Minuscules, chiffres et tirets, ex. heures-supplementaires-interim" errors={e.slug}>
        <Input name="slug" defaultValue={page?.slug} required maxLength={160} pattern="[a-z0-9]+(-[a-z0-9]+)*(/[a-z0-9]+(-[a-z0-9]+)*)?" />
      </Field>
      <Field id="pg-desc" label="Description (balise meta, 320 caractères max.)" errors={e.description}>
        <Textarea name="description" defaultValue={page?.description} required rows={2} maxLength={320} />
      </Field>
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="pg-body" className="text-sm font-medium">
            Texte (Markdown)
          </label>
          <button type="button" onClick={() => setPreview((p) => !p)} className="text-sm underline underline-offset-4" aria-pressed={preview}>
            {preview ? "Revenir à l'édition" : "Aperçu"}
          </button>
        </div>
        <Textarea id="pg-body" name="body" value={body} onChange={(ev) => setBody(ev.target.value)} required rows={20} className={preview ? "hidden" : "font-mono text-sm"} />
        {preview && <Markdown source={body} className="prose-app min-h-80 rounded-xl border bg-card p-5" />}
        {e.body && <p className="text-sm text-gap">{e.body.join(" ")}</p>}
      </div>
      <label className="flex w-fit items-center gap-2 text-sm">
        <input type="checkbox" name="published" defaultChecked={page?.published} className="size-4 accent-primary" /> Publiée
      </label>
      <SubmitButton className="w-fit">Enregistrer</SubmitButton>
    </form>
  );
}
