"use client";

import { openDB, type IDBPDatabase } from "idb";

/**
 * File d'attente hors ligne (IndexedDB).
 * Chaque opération porte un clientId stable : la synchronisation est idempotente côté serveur.
 */
export type QueuedOp =
  | {
      type: "upsertEntry";
      clientId: string;
      contractId: string;
      missionId?: string | null;
      start: string;
      end: string | null;
      breakMinutes: number;
      breaks?: { start: string; end: string }[];
      kind: "NORMAL" | "NIGHT" | "SUNDAY" | "HOLIDAY" | "ON_CALL";
      note?: string | null;
      source: "TIMER" | "MANUAL";
    }
  | { type: "deleteEntry"; clientId: string };

export type QueueRecord = { id?: number; op: QueuedOp; queuedAt: number; attempts: number };

export const DB_NAME = "vmp-offline";
export const STORE = "queue";
const EVENT = "vmp-queue-changed";

let dbPromise: Promise<IDBPDatabase> | null = null;
function getDb() {
  dbPromise ??= openDB(DB_NAME, 1, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
      if (!db.objectStoreNames.contains("state")) db.createObjectStore("state");
    },
  });
  return dbPromise;
}

export async function enqueue(op: QueuedOp) {
  const db = await getDb();
  await db.add(STORE, { op, queuedAt: Date.now(), attempts: 0 } satisfies QueueRecord);
  window.dispatchEvent(new Event(EVENT));
  try {
    const reg = (await navigator.serviceWorker?.ready) as ServiceWorkerRegistration & {
      sync?: { register(tag: string): Promise<void> };
    };
    await reg?.sync?.register("vmp-sync");
  } catch {}
}

export async function pending(): Promise<QueueRecord[]> {
  const db = await getDb();
  return db.getAll(STORE);
}

export async function pendingCount(): Promise<number> {
  const db = await getDb();
  return db.count(STORE);
}

/** État local du chrono en cours (pour un démarrage hors ligne). */
export async function setLocalTimer(value: unknown) {
  const db = await getDb();
  if (value == null) await db.delete("state", "timer");
  else await db.put("state", value, "timer");
}

export async function getLocalTimer<T>(): Promise<T | undefined> {
  const db = await getDb();
  return db.get("state", "timer");
}

/** Coupure en cours (pointage interrompu, reprise attendue) : propre à l'appareil. */
export async function setLocalPause(value: unknown) {
  const db = await getDb();
  if (value == null) await db.delete("state", "pause");
  else await db.put("state", value, "pause");
}

export async function getLocalPause<T>(): Promise<T | undefined> {
  const db = await getDb();
  return db.get("state", "pause");
}

let syncing: Promise<{ synced: number; failed: number }> | null = null;

/** Envoie la file au serveur. Retourne le nombre d'opérations synchronisées. */
export function flush(): Promise<{ synced: number; failed: number }> {
  syncing ??= (async () => {
    try {
      const db = await getDb();
      const items: QueueRecord[] = await db.getAll(STORE);
      if (!items.length || !navigator.onLine) return { synced: 0, failed: 0 };
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ops: items.map((i) => i.op) }),
        credentials: "same-origin",
      });
      if (!res.ok) return { synced: 0, failed: items.length };
      const body = (await res.json()) as { results: { clientId: string; ok: boolean }[] };
      const okIds = new Set(body.results.filter((r) => r.ok).map((r) => r.clientId));
      const tx = db.transaction(STORE, "readwrite");
      let synced = 0;
      for (const item of items) {
        if (okIds.has(item.op.clientId)) {
          await tx.store.delete(item.id!);
          synced++;
        } else {
          await tx.store.put({ ...item, attempts: item.attempts + 1 });
        }
      }
      await tx.done;
      window.dispatchEvent(new Event(EVENT));
      return { synced, failed: items.length - synced };
    } catch {
      return { synced: 0, failed: -1 };
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

export function onQueueChange(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

export function newClientId(): string {
  return crypto.randomUUID();
}
