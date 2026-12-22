import "server-only";
import { db } from "@/lib/db";
import { Prisma } from "@/lib/generated/prisma/client";
import { syncOp, type SyncOp } from "@/lib/validation/entries";

export type OpResult = { clientId: string; ok: boolean; error?: string };

/**
 * Applique un lot d'opérations de pointage (synchro hors ligne ou saisie directe).
 * Idempotent : l'identifiant client sert de clé. Règle anti-course : une opération
 * « chrono en cours » (end = null) n'efface jamais une fin déjà enregistrée.
 */
export async function applyOps(userId: string, rawOps: unknown[]): Promise<OpResult[]> {
  const contracts = await db.contract.findMany({ where: { userId }, select: { id: true, missions: { select: { id: true } } } });
  const owned = new Map(contracts.map((c) => [c.id, new Set(c.missions.map((m) => m.id))]));
  const results: OpResult[] = [];

  for (const raw of rawOps) {
    const parsed = syncOp.safeParse(raw);
    const clientId = typeof (raw as { clientId?: unknown })?.clientId === "string" ? (raw as { clientId: string }).clientId : "?";
    if (!parsed.success) {
      // Une opération invalide ne sera jamais acceptée : on l'acquitte pour vider la file
      results.push({ clientId, ok: true, error: parsed.error.issues[0]?.message ?? "invalide" });
      continue;
    }
    const op: SyncOp = parsed.data;
    try {
      const existing = await db.timeEntry.findUnique({ where: { clientId: op.clientId } });
      if (existing && existing.userId !== userId) {
        results.push({ clientId: op.clientId, ok: true, error: "conflit d'identifiant" });
        continue;
      }
      if (op.type === "deleteEntry") {
        if (existing) await db.timeEntry.delete({ where: { id: existing.id } });
        results.push({ clientId: op.clientId, ok: true });
        continue;
      }
      const missions = owned.get(op.contractId);
      if (!missions) {
        results.push({ clientId: op.clientId, ok: true, error: "contrat inconnu" });
        continue;
      }
      const missionId = op.missionId && missions.has(op.missionId) ? op.missionId : null;
      const end = op.end ? new Date(op.end) : existing?.end && !op.end ? existing.end : null;
      const data = {
        contractId: op.contractId,
        missionId,
        start: new Date(op.start),
        end,
        breakMinutes: op.breakMinutes,
        // Pauses avec horaire : remplacées si l'opération les donne, sinon inchangées
        ...(op.breaks !== undefined ? { breaks: op.breaks.length ? op.breaks : Prisma.DbNull } : {}),
        kind: op.kind,
        note: op.note ?? null,
      };
      if (existing) await db.timeEntry.update({ where: { id: existing.id }, data });
      else await db.timeEntry.create({ data: { ...data, clientId: op.clientId, userId, source: op.source } });
      results.push({ clientId: op.clientId, ok: true });
    } catch (e) {
      results.push({ clientId: op.clientId, ok: false, error: e instanceof Error ? e.message : "erreur" });
    }
  }
  return results;
}
