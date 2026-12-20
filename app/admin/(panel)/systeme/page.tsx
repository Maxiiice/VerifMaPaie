import { ActionForm } from "@/components/forms/action-form";
import { Check, InlineAction } from "@/components/admin/check";
import { DataTable } from "@/components/admin/data-table";
import { AdminHeader } from "@/components/admin/stat";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { KNOWN_FLAGS } from "@/lib/flags";
import { fmt } from "@/lib/format";
import type { Prisma } from "@/lib/generated/prisma/client";
import { tableParams } from "@/lib/server/admin-table";
import { requireAdmin } from "@/lib/server/dal";
import { getMaintenance } from "@/lib/server/settings";
import { saveFlagAction, saveSettingAction, setMaintenanceAction, toggleFlagAction } from "../actions";

export const metadata = { title: "Système" };

const LEVEL = { INFO: "unset", WARN: "missing", ERROR: "gap" } as const;

export default async function SystemPage({ searchParams }: PageProps<"/admin/systeme">) {
  await requireAdmin();
  const p = tableParams(await searchParams, { sorts: ["createdAt"] as const, defaultSort: "createdAt", filters: ["level"], pageSize: 30 });
  const where: Prisma.ErrorLogWhereInput = {
    ...(p.q ? { OR: [{ message: { contains: p.q } }, { path: { contains: p.q } }, { digest: p.q }] } : {}),
    ...(p.filters.level === "INFO" || p.filters.level === "WARN" || p.filters.level === "ERROR" ? { level: p.filters.level } : {}),
  };
  const [maintenance, flags, settings, total, logs] = await Promise.all([
    getMaintenance(),
    db.featureFlag.findMany({ orderBy: { key: "asc" } }),
    db.siteSetting.findMany({ where: { key: { not: "maintenance" } }, orderBy: { key: "asc" } }),
    db.errorLog.count({ where }),
    db.errorLog.findMany({ where, orderBy: { createdAt: p.dir }, skip: p.skip, take: p.pageSize }),
  ]);
  const stored = new Map(flags.map((f) => [f.key, f]));
  const allFlags = [
    ...Object.entries(KNOWN_FLAGS).map(([key, def]) => ({ key, description: stored.get(key)?.description || def.description, enabled: stored.get(key)?.enabled ?? def.default, known: true })),
    ...flags.filter((f) => !(f.key in KNOWN_FLAGS)).map((f) => ({ ...f, known: false })),
  ];

  return (
    <>
      <AdminHeader title="Système" description="Mode maintenance, feature flags, paramètres du site et journal des erreurs." />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <section aria-labelledby="maint-title" className={`rounded-2xl border bg-card p-5 ${maintenance.enabled ? "border-gap/50" : ""}`}>
          <h2 id="maint-title" className="mb-1 flex items-center gap-2 text-xl font-semibold">
            Mode maintenance <Badge variant={maintenance.enabled ? "gap" : "ok"}>{maintenance.enabled ? "Activé" : "Désactivé"}</Badge>
          </h2>
          <p className="mb-3 text-sm text-muted-foreground">Le site et l&apos;application répondent 503 avec ce message ; l&apos;administration reste accessible.</p>
          <ActionForm action={setMaintenanceAction} submitLabel="Appliquer">
            <div className="grid gap-1.5">
              <Label htmlFor="maint-msg">Message affiché</Label>
              <Textarea id="maint-msg" name="message" rows={2} maxLength={500} defaultValue={maintenance.message} placeholder="Nous mettons VérifMaPaie à jour, retour vers 14 h." />
            </div>
            <Check name="enabled" label="Activer la maintenance" defaultChecked={maintenance.enabled} />
          </ActionForm>
        </section>

        <section aria-labelledby="flags-title" className="rounded-2xl border bg-card p-5">
          <h2 id="flags-title" className="mb-3 text-xl font-semibold">Feature flags</h2>
          <ul className="grid gap-2">
            {allFlags.map((f) => (
              <li key={f.key} className="flex items-center justify-between gap-3 border-b pb-2 last:border-0">
                <div className="min-w-0">
                  <p className="font-mono text-sm">{f.key}</p>
                  <p className="text-xs text-muted-foreground">{f.description || "—"}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge variant={f.enabled ? "ok" : "unset"}>{f.enabled ? "On" : "Off"}</Badge>
                  {stored.has(f.key) ? (
                    <InlineAction action={toggleFlagAction} fields={{ key: f.key }} label={f.enabled ? "Couper" : "Activer"} />
                  ) : (
                    <form action={async (fd: FormData) => {
                      "use server";
                      await saveFlagAction({}, fd);
                    }}>
                      <input type="hidden" name="key" value={f.key} />
                      <input type="hidden" name="description" value={f.description} />
                      {!f.enabled && <input type="hidden" name="enabled" value="on" />}
                      <button type="submit" className="text-sm underline-offset-4 hover:underline">
                        {f.enabled ? "Couper" : "Activer"}
                      </button>
                    </form>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium">Créer un flag</summary>
            <ActionForm action={saveFlagAction} submitLabel="Créer" resetOnSuccess className="mt-2">
              <div className="grid gap-1.5">
                <Label htmlFor="flag-key">Clé</Label>
                <Input id="flag-key" name="key" required pattern="[a-z0-9_.\-]{2,60}" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="flag-desc">Description</Label>
                <Input id="flag-desc" name="description" maxLength={300} />
              </div>
              <Check name="enabled" label="Activé" />
            </ActionForm>
          </details>
        </section>
      </div>

      <section aria-labelledby="settings-title" className="mt-8">
        <h2 id="settings-title" className="mb-3 text-xl font-semibold">Paramètres du site</h2>
        <p className="mb-3 text-sm text-muted-foreground">Valeurs JSON. Exemples : <code>contact_email</code> → <code>&quot;contact@exemple.fr&quot;</code>, <code>demo_ttl_hours</code> → <code>24</code>.</p>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
          {settings.map((s) => (
            <details key={s.key} className="rounded-2xl border bg-card p-4">
              <summary className="cursor-pointer">
                <span className="font-mono text-sm">{s.key}</span>
                <span className="block truncate text-xs text-muted-foreground">{JSON.stringify(s.value)}</span>
              </summary>
              <ActionForm action={saveSettingAction} submitLabel="Enregistrer" className="mt-3">
                <input type="hidden" name="key" value={s.key} />
                <Label htmlFor={`set-${s.key}`} className="sr-only">
                  Valeur
                </Label>
                <Textarea id={`set-${s.key}`} name="value" rows={3} className="font-mono text-sm" defaultValue={JSON.stringify(s.value, null, 2)} />
              </ActionForm>
            </details>
          ))}
          <div className="rounded-2xl border border-dashed bg-card p-4">
            <h3 className="mb-2 font-semibold">Nouveau paramètre</h3>
            <ActionForm action={saveSettingAction} submitLabel="Ajouter" resetOnSuccess>
              <div className="grid gap-1.5">
                <Label htmlFor="set-new-key">Clé</Label>
                <Input id="set-new-key" name="key" required pattern="[a-z0-9_.\-]{2,60}" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="set-new-value">Valeur (JSON)</Label>
                <Textarea id="set-new-value" name="value" rows={2} className="font-mono text-sm" required />
              </div>
            </ActionForm>
          </div>
        </div>
      </section>

      <section aria-labelledby="logs-title" className="mt-10">
        <h2 id="logs-title" className="mb-3 text-xl font-semibold">Journal des erreurs</h2>
        <DataTable
          base="/admin/systeme"
          params={p}
          total={total}
          caption="Journal des erreurs"
          searchPlaceholder="Message, chemin ou digest…"
          filters={[{ name: "level", label: "Niveau", options: [{ value: "ERROR", label: "Erreurs" }, { value: "WARN", label: "Avertissements" }, { value: "INFO", label: "Infos" }] }]}
          columns={[
            { key: "createdAt", label: "Quand", sortable: true },
            { key: "level", label: "Niveau" },
            { key: "message", label: "Message", className: "min-w-72" },
            { key: "path", label: "Chemin" },
          ]}
          rows={logs.map((l) => ({
            id: l.id,
            cells: [
              <span key="d" className="figures whitespace-nowrap">
                {fmt.dateShort(l.createdAt)} {fmt.time(l.createdAt)}
              </span>,
              <Badge key="l" variant={LEVEL[l.level]}>{l.level}</Badge>,
              <details key="m">
                <summary className="cursor-pointer break-words">{l.message}</summary>
                {l.stack && <pre className="mt-2 max-h-64 overflow-auto rounded-lg bg-muted p-2 text-xs whitespace-pre-wrap">{l.stack}</pre>}
                {l.digest && <p className="mt-1 text-xs text-muted-foreground">digest {l.digest}</p>}
              </details>,
              <span key="p" className="font-mono text-xs break-all">{l.path ?? "—"}</span>,
            ],
          }))}
        />
      </section>
    </>
  );
}
