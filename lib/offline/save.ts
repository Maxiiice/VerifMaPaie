"use client";

import { enqueue, type QueuedOp } from "./queue";

/**
 * Enregistre des opérations de pointage : en ligne → /api/sync (délai max 8 s) ;
 * hors ligne ou en échec réseau → file IndexedDB, synchronisée au retour du réseau.
 */
export async function saveOps(ops: QueuedOp[]): Promise<{ status: "synced" | "queued"; errors: string[] }> {
  if (navigator.onLine) {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 8000);
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ops }),
        signal: ctrl.signal,
        credentials: "same-origin",
      });
      clearTimeout(t);
      if (res.ok) {
        const body = (await res.json()) as { results: { ok: boolean; error?: string }[] };
        return { status: "synced", errors: body.results.filter((r) => r.error).map((r) => r.error!) };
      }
      if (res.status === 401) throw new Error("Session expirée : reconnectez-vous.");
      if (res.status >= 400 && res.status < 500) throw new Error("Requête refusée");
    } catch (e) {
      if (e instanceof Error && !/abort|fetch|network/i.test(e.message)) throw e;
    }
  }
  for (const op of ops) await enqueue(op);
  return { status: "queued", errors: [] };
}
