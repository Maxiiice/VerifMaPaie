import "server-only";
import { db } from "@/lib/db";
import { KNOWN_FLAGS, type KnownFlag } from "@/lib/flags";

/** Paramètres du site et feature flags, avec un petit cache mémoire (15 s). */
const TTL = 15_000;
const memo = new Map<string, { at: number; value: unknown }>();

async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value as T;
  const value = await load();
  memo.set(key, { at: Date.now(), value });
  return value;
}

export function invalidateSettings() {
  memo.clear();
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  return cached(`s:${key}`, async () => {
    const row = await db.siteSetting.findUnique({ where: { key } }).catch(() => null);
    return (row?.value as T) ?? fallback;
  });
}

export async function isFeatureEnabled(key: string, fallback = false): Promise<boolean> {
  return cached(`f:${key}`, async () => {
    const row = await db.featureFlag.findUnique({ where: { key } }).catch(() => null);
    return row ? row.enabled : fallback;
  });
}

export type MaintenanceSetting = { enabled: boolean; message: string };

export function getMaintenance() {
  return getSetting<MaintenanceSetting>("maintenance", { enabled: false, message: "" });
}

/** Flag connu, avec sa valeur par défaut documentée dans lib/flags.ts. */
export function flag(key: KnownFlag) {
  return isFeatureEnabled(key, KNOWN_FLAGS[key].default);
}
