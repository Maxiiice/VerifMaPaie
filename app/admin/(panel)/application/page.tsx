import { ActionForm } from "@/components/forms/action-form";
import { AdminHeader, Stat } from "@/components/admin/stat";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { db } from "@/lib/db";
import { CLIENT_HEADER, PLATFORM_LABEL, type ClientPlatform } from "@/lib/client-platform";
import { KNOWN_FLAGS } from "@/lib/flags";
import { requireAdmin } from "@/lib/server/dal";
import { APP_CONFIG_API_VERSION, getMobileSettings } from "@/lib/server/mobile-app";
import { todayKey } from "@/lib/time/tz";
import { saveMobileSettingsAction } from "../actions";

export const metadata = { title: "Application mobile" };

const PLATFORMS = [
  { key: "ios", label: "iOS (App Store)", store: "https://apps.apple.com/fr/app/…" },
  { key: "android", label: "Android (Google Play)", store: "https://play.google.com/store/apps/details?id=…" },
] as const;

export default async function MobileAppPage() {
  await requireAdmin();
  const settings = await getMobileSettings();
  const since = new Date(new Date(`${todayKey()}T00:00:00Z`).getTime() - 29 * 86_400_000);
  const usage = await db.activityDay.groupBy({ by: ["client"], where: { day: { gte: since }, user: { isDemo: false } }, _count: { _all: true } });
  const count = (c: ClientPlatform) => usage.find((u) => u.client === c)?._count._all ?? 0;

  return (
    <>
      <AdminHeader
        title="Application mobile"
        description="Préparation des applications iOS et Android : versions minimales, liens des stores et configuration publique lue au démarrage de l'application."
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(["web", "pwa", "ios", "android"] as const).map((c) => (
          <Stat key={c} label={PLATFORM_LABEL[c]} value={count(c).toLocaleString("fr-FR")} hint="jours-utilisateurs sur 30 jours" />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
        <section aria-labelledby="mobile-settings" className="rounded-2xl border bg-card p-5">
          <h2 id="mobile-settings" className="mb-1 text-xl font-semibold">Versions et stores</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Laisser vide tant que l&apos;application n&apos;est pas publiée. Sous la version minimale, l&apos;application demande une mise à jour obligatoire ; sous la dernière version, elle la
            propose.
          </p>
          <ActionForm action={saveMobileSettingsAction} submitLabel="Enregistrer">
            {PLATFORMS.map((p) => (
              <fieldset key={p.key} className="grid gap-3 rounded-xl border p-3">
                <legend className="px-1 text-sm font-semibold">{p.label}</legend>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-1.5">
                    <Label htmlFor={`${p.key}-min`}>Version minimale</Label>
                    <Input id={`${p.key}-min`} name={`${p.key}.minVersion`} defaultValue={settings[p.key].minVersion} placeholder="1.0.0" inputMode="decimal" />
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor={`${p.key}-latest`}>Dernière version</Label>
                    <Input id={`${p.key}-latest`} name={`${p.key}.latestVersion`} defaultValue={settings[p.key].latestVersion} placeholder="1.2.0" inputMode="decimal" />
                  </div>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={`${p.key}-store`}>Lien du store</Label>
                  <Input id={`${p.key}-store`} name={`${p.key}.storeUrl`} type="url" defaultValue={settings[p.key].storeUrl} placeholder={p.store} />
                </div>
              </fieldset>
            ))}
            <div className="grid gap-1.5">
              <Label htmlFor="update-message">Message de mise à jour</Label>
              <Textarea id="update-message" name="updateMessage" rows={2} maxLength={300} defaultValue={settings.updateMessage} placeholder="Une nouvelle version corrige la lecture des bulletins scannés." />
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-sm font-medium">Feature flags transmis à l&apos;application</legend>
              {Object.entries(KNOWN_FLAGS).map(([key, def]) => (
                <label key={key} className="flex w-fit cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" name="publicFlags" value={key} defaultChecked={settings.publicFlags.includes(key)} className="size-4 accent-primary" />
                  <span className="font-mono">{key}</span> <span className="text-muted-foreground">— {def.description}</span>
                </label>
              ))}
            </fieldset>
          </ActionForm>
        </section>

        <section aria-labelledby="mobile-api" className="rounded-2xl border bg-card p-5">
          <h2 id="mobile-api" className="mb-1 text-xl font-semibold">Contrat de l&apos;API</h2>
          <div className="grid gap-3 text-sm">
            <p>
              <code className="rounded bg-muted px-1.5 py-0.5">GET /api/app/config</code> — public, sans session, joignable pendant la maintenance. Version du format :{" "}
              <span className="figures">{APP_CONFIG_API_VERSION}</span>.
            </p>
            <p>
              L&apos;application ajoute <code className="rounded bg-muted px-1.5 py-0.5">VerifMaPaieApp/ios/1.2.0</code> (ou <code>android/…</code>) à son agent utilisateur ; un autre client peut envoyer l&apos;en-tête <code className="rounded bg-muted px-1.5 py-0.5">{CLIENT_HEADER}: ios/1.2.0</code> :
              la réponse indique alors si une mise à jour est obligatoire, et les statistiques comptent la plateforme.
            </p>
            <p>La PWA installée sur l&apos;écran d&apos;accueil est déjà comptée à part (« Application installée »).</p>
            <pre className="overflow-x-auto rounded-xl bg-muted p-3 text-xs leading-relaxed">{`{
  "apiVersion": 1,
  "serverTime": "2026-12-22T10:00:00.000Z",
  "maintenance": { "enabled": false, "message": "" },
  "flags": { "signup": true, "demo": true, "ocr": true },
  "platforms": {
    "ios": { "minVersion": "1.0.0", "latestVersion": "1.2.0", "storeUrl": "…" },
    "android": { "minVersion": null, "latestVersion": null, "storeUrl": null }
  },
  "client": { "platform": "ios", "version": "0.9.0",
              "updateRequired": true, "updateAvailable": true, "storeUrl": "…" },
  "updateMessage": "…",
  "announcements": [{ "id": "…", "title": "…", "body": "…", "level": "INFO" }]
}`}</pre>
            <p className="text-muted-foreground">
              <a href="/api/app/config" className="underline underline-offset-4">
                Voir la réponse actuelle
              </a>
            </p>
          </div>
        </section>
      </div>
    </>
  );
}
