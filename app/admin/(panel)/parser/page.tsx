import { ActionForm } from "@/components/forms/action-form";
import { Check, InlineAction } from "@/components/admin/check";
import { DataTable } from "@/components/admin/data-table";
import { AdminHeader } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { db } from "@/lib/db";
import { fmt } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { PAYSLIP_CODES, PAYSLIP_CODE_KEYS } from "@/lib/payslip/codes";
import { tableParams } from "@/lib/server/admin-table";
import { requireAdmin } from "@/lib/server/dal";
import { resolveRecognizedLabels } from "@/lib/server/payslips";
import { deleteSynonymAction, dismissUnrecognizedAction, reparsePayslipsAction, saveSynonymAction, toggleSynonymAction } from "../actions";

export const metadata = { title: "Parser" };

function CodeSelect({ id, defaultValue }: { id: string; defaultValue?: string }) {
  return (
    <select id={id} name="code" required defaultValue={defaultValue ?? ""} className="h-10 w-full min-w-0 rounded-xl border border-input bg-card px-3 text-sm">
      <option value="" disabled>
        Choisir un code…
      </option>
      {PAYSLIP_CODE_KEYS.map((k) => (
        <option key={k} value={k}>
          {PAYSLIP_CODES[k].label} ({k})
        </option>
      ))}
    </select>
  );
}

export default async function ParserPage({ searchParams }: PageProps<"/admin/parser">) {
  await requireAdmin();
  // Copie le dictionnaire par défaut au premier passage, retire de la file les libellés désormais reconnus
  await resolveRecognizedLabels();
  const p = tableParams(await searchParams, { sorts: ["pattern", "code", "updatedAt"] as const, defaultSort: "code", defaultDir: "asc", filters: ["code", "active"], pageSize: 30 });
  const where: Prisma.SynonymEntryWhereInput = {
    ...(p.q ? { pattern: { contains: p.q } } : {}),
    ...(p.filters.code ? { code: p.filters.code } : {}),
    ...(p.filters.active === "oui" ? { active: true } : p.filters.active === "non" ? { active: false } : {}),
  };
  const [total, synonyms, queue, queueTotal] = await Promise.all([
    db.synonymEntry.count({ where }),
    db.synonymEntry.findMany({ where, orderBy: [{ [p.sort]: p.dir }, { pattern: "asc" }], skip: p.skip, take: p.pageSize }),
    db.unrecognizedLabel.findMany({ where: { resolved: false }, orderBy: [{ occurrences: "desc" }, { lastSeenAt: "desc" }], take: 20 }),
    db.unrecognizedLabel.count({ where: { resolved: false } }),
  ]);

  return (
    <>
      <AdminHeader
        title="Parser"
        description="Le dictionnaire relie un libellé de bulletin (normalisé : minuscules, sans accents) à un code canonique. Le motif le plus long l'emporte. Les modifications s'appliquent aux prochaines analyses."
      />

      <section aria-labelledby="reparse-title" className="mb-8 rounded-2xl border bg-card p-5">
        <h2 id="reparse-title" className="mb-1 text-xl font-semibold">
          Relire les bulletins déjà déposés
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          Après une mise à jour du dictionnaire ou de la lecture, relit tous les bulletins à partir de leur texte déjà extrait et relance
          leurs contrôles. Les bulletins corrigés ou saisis à la main ne sont pas modifiés.
        </p>
        <ActionForm action={reparsePayslipsAction} submitLabel="Relire tous les bulletins" variant="outline">
          {null}
        </ActionForm>
      </section>

      <section aria-labelledby="queue-title">
        <h2 id="queue-title" className="mb-3 text-xl font-semibold">
          Libellés non reconnus <Badge variant={queueTotal ? "missing" : "ok"}>{queueTotal}</Badge>
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">Seul le libellé normalisé est conservé (aucun montant, aucune donnée personnelle).</p>
        {queue.length === 0 ? (
          <p className="rounded-2xl border bg-card p-6 text-center text-muted-foreground">File vide : tous les libellés lus ont été reconnus.</p>
        ) : (
          <ul className="grid gap-3">
            {queue.map((u) => (
              <li key={u.id} className="rounded-2xl border bg-card p-4">
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono text-sm break-all">{u.label}</p>
                  <p className="text-xs text-muted-foreground">
                    vu {u.occurrences} fois · dernier le {fmt.dateShort(u.lastSeenAt)}
                  </p>
                </div>
                <ActionForm action={saveSynonymAction} submitLabel="Ajouter au dictionnaire" variant="outline" className="md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] md:items-end">
                  <input type="hidden" name="unrecognizedId" value={u.id} />
                  <div className="grid gap-1.5">
                    <Label htmlFor={`q-p-${u.id}`}>Motif</Label>
                    <Input id={`q-p-${u.id}`} name="pattern" defaultValue={u.label.slice(0, 191)} required />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`q-c-${u.id}`}>Code</Label>
                    <CodeSelect id={`q-c-${u.id}`} />
                  </div>
                </ActionForm>
                <div className="mt-2">
                  <InlineAction action={dismissUnrecognizedAction} fields={{ id: u.id }} label="Ignorer ce libellé" />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="dict-title" className="mt-10">
        <h2 id="dict-title" className="mb-3 text-xl font-semibold">Dictionnaire de synonymes</h2>
        <details className="mb-4 max-w-3xl rounded-2xl border border-dashed bg-card p-4">
          <summary className="cursor-pointer font-medium">Ajouter un synonyme</summary>
          <ActionForm action={saveSynonymAction} submitLabel="Ajouter" resetOnSuccess className="mt-3">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="syn-pattern">Motif</Label>
                <Input id="syn-pattern" name="pattern" required maxLength={191} placeholder="ex. hs 125" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="syn-code">Code</Label>
                <CodeSelect id="syn-code" />
              </div>
            </div>
            <Check name="isRegex" label="Expression régulière (avancé)" />
          </ActionForm>
        </details>
        <DataTable
          base="/admin/parser"
          params={p}
          total={total}
          caption="Dictionnaire de synonymes"
          searchPlaceholder="Motif…"
          filters={[
            { name: "code", label: "Code", options: PAYSLIP_CODE_KEYS.map((k) => ({ value: k, label: PAYSLIP_CODES[k].label })) },
            { name: "active", label: "État", options: [{ value: "oui", label: "Actifs" }, { value: "non", label: "Désactivés" }] },
          ]}
          columns={[
            { key: "pattern", label: "Motif", sortable: true },
            { key: "code", label: "Code", sortable: true },
            { key: "updatedAt", label: "Modifié", sortable: true },
            { key: "actions", label: "Actions", align: "right" },
          ]}
          rows={synonyms.map((s) => ({
            id: s.id,
            cells: [
              <span key="p" className={s.active ? "font-mono" : "font-mono text-muted-foreground line-through"}>
                {s.pattern} {s.isRegex && <Badge variant="outline">regex</Badge>}
              </span>,
              <span key="c" className="text-sm">
                {PAYSLIP_CODES[s.code as keyof typeof PAYSLIP_CODES]?.label ?? s.code}
              </span>,
              fmt.dateShort(s.updatedAt),
              <span key="a" className="flex justify-end gap-3">
                <InlineAction action={toggleSynonymAction} fields={{ id: s.id }} label={s.active ? "Désactiver" : "Activer"} />
                <InlineAction action={deleteSynonymAction} fields={{ id: s.id }} label="Supprimer" tone="danger" />
              </span>,
            ],
          }))}
        />
      </section>
    </>
  );
}
