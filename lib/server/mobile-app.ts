import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { compareVersions, parseClientHeader } from "@/lib/client-platform";
import { KNOWN_FLAGS, type KnownFlag } from "@/lib/flags";
import { flag, getMaintenance, getSetting } from "./settings";
import { nativePushConfigured } from "@/lib/push/native";

/**
 * Préparation de l'application mobile (iOS / Android) : réglages gérés depuis /admin/application,
 * exposés en JSON public par /api/app/config. L'application les lit au démarrage pour savoir si
 * elle doit forcer une mise à jour, afficher la maintenance ou des annonces.
 */
export const MOBILE_SETTING_KEY = "mobile_app";
/** Version du contrat de /api/app/config : à augmenter si un champ change de sens. */
export const APP_CONFIG_API_VERSION = 1;

const version = z.union([z.literal(""), z.string().regex(/^\d{1,3}(\.\d{1,4}){0,3}$/, "Version au format 1.2.3")]);
const url = z.union([z.literal(""), z.url("Adresse invalide").max(300)]);
const platform = z.object({ minVersion: version, latestVersion: version, storeUrl: url });
export const mobileSettingsSchema = z.object({
  ios: platform,
  android: platform,
  updateMessage: z.string().trim().max(300),
  publicFlags: z.array(z.string().max(60)).max(30),
});
export type MobileSettings = z.infer<typeof mobileSettingsSchema>;

export const DEFAULT_MOBILE: MobileSettings = {
  ios: { minVersion: "", latestVersion: "", storeUrl: "" },
  android: { minVersion: "", latestVersion: "", storeUrl: "" },
  updateMessage: "",
  publicFlags: Object.keys(KNOWN_FLAGS),
};

export async function getMobileSettings(): Promise<MobileSettings> {
  const raw = await getSetting<unknown>(MOBILE_SETTING_KEY, null);
  const p = mobileSettingsSchema.safeParse(raw);
  return p.success ? p.data : DEFAULT_MOBILE;
}

/** Configuration publique lue par l'application (aucune donnée personnelle). */
export async function appConfig(clientHeader: string | null) {
  const [settings, maintenance] = await Promise.all([getMobileSettings(), getMaintenance()]);
  const now = new Date();
  const announcements = await db.announcement
    .findMany({ where: { active: true, startsAt: { lte: now }, OR: [{ endsAt: null }, { endsAt: { gte: now } }] }, orderBy: { startsAt: "desc" }, take: 5 })
    .catch(() => []);
  const flags: Record<string, boolean> = {};
  for (const key of settings.publicFlags) if (key in KNOWN_FLAGS) flags[key] = await flag(key as KnownFlag);

  const client = parseClientHeader(clientHeader);
  const target = client ? settings[client.platform] : null;
  const updateRequired = !!(client?.version && target?.minVersion && compareVersions(client.version, target.minVersion) < 0);
  const updateAvailable = !!(client?.version && target?.latestVersion && compareVersions(client.version, target.latestVersion) < 0);

  return {
    apiVersion: APP_CONFIG_API_VERSION,
    serverTime: now.toISOString(),
    maintenance: { enabled: maintenance.enabled, message: maintenance.enabled ? maintenance.message : "" },
    flags,
    // Notifications de l'application configurées sur ce serveur (clés APNs / FCM présentes)
    nativePush: nativePushConfigured(),
    platforms: {
      ios: { minVersion: settings.ios.minVersion || null, latestVersion: settings.ios.latestVersion || null, storeUrl: settings.ios.storeUrl || null },
      android: { minVersion: settings.android.minVersion || null, latestVersion: settings.android.latestVersion || null, storeUrl: settings.android.storeUrl || null },
    },
    client: client ? { platform: client.platform, version: client.version, updateRequired, updateAvailable, storeUrl: target?.storeUrl || null } : null,
    updateMessage: settings.updateMessage || null,
    announcements: announcements.map((a) => ({ id: a.id, title: a.title, body: a.body, level: a.level, startsAt: a.startsAt.toISOString(), endsAt: a.endsAt?.toISOString() ?? null })),
  };
}
