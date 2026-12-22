"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { addDays, dayKey, fromParisLocal, timeOfDay, weekStartKey } from "@/lib/time/tz";
import { dateKeySchema, expenseSchema, templateSchema } from "@/lib/validation/entries";
import type { FormState } from "@/lib/validation/auth";
import { readBreaks } from "@/lib/time/breaks";
import { Prisma } from "@/lib/generated/prisma/client";

export type ActionResult = { ok: boolean; message: string };

export async function saveTemplateAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = templateSchema.safeParse({
    ...Object.fromEntries(formData),
    weekdays: formData.getAll("weekdays"),
  });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  const owned = await db.contract.findFirst({ where: { id: d.contractId, userId: user.id }, select: { id: true } });
  if (!owned) return { error: "Contrat introuvable." };
  await db.shiftTemplate.create({ data: { ...d, weekdays: d.weekdays, userId: user.id } });
  revalidatePath("/app/heures/modeles");
  return { ok: true, message: "Modèle enregistré." };
}

export async function deleteTemplateAction(formData: FormData) {
  const user = await requireUser();
  await db.shiftTemplate.deleteMany({ where: { id: String(formData.get("id")), userId: user.id } });
  revalidatePath("/app/heures/modeles");
}

/** Applique un modèle récurrent à une semaine (jours déjà pointés sur ce contrat ignorés). */
export async function applyTemplateAction(templateId: string, weekStart: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!dateKeySchema.safeParse(weekStart).success) return { ok: false, message: "Semaine invalide" };
  const tpl = await db.shiftTemplate.findFirst({ where: { id: templateId, userId: user.id } });
  if (!tpl) return { ok: false, message: "Modèle introuvable" };
  const monday = weekStartKey(weekStart);
  const weekdays = z.array(z.number().int().min(1).max(7)).parse(tpl.weekdays);
  const existing = await db.timeEntry.findMany({
    where: { userId: user.id, contractId: tpl.contractId, start: { gte: fromParisLocal(monday), lt: fromParisLocal(addDays(monday, 7)) } },
    select: { start: true },
  });
  const busy = new Set(existing.map((e) => dayKey(e.start)));
  const data = weekdays
    .map((wd) => addDays(monday, wd - 1))
    .filter((day) => !busy.has(day))
    .map((day) => {
      const start = fromParisLocal(day, tpl.startTime);
      let end = fromParisLocal(day, tpl.endTime);
      if (end <= start) end = fromParisLocal(addDays(day, 1), tpl.endTime);
      return {
        clientId: randomUUID(),
        userId: user.id,
        contractId: tpl.contractId,
        start,
        end,
        breakMinutes: tpl.breakMinutes,
        kind: tpl.kind,
        source: "TEMPLATE" as const,
      };
    });
  if (data.length) await db.timeEntry.createMany({ data });
  revalidatePath("/app", "layout");
  return { ok: true, message: data.length ? `${data.length} pointage(s) ajouté(s).` : "Ces jours sont déjà pointés." };
}

/** Duplique une semaine vers la suivante, en conservant les heures locales (changements d'heure gérés). */
export async function duplicateWeekAction(fromWeek: string, toWeek: string): Promise<ActionResult> {
  const user = await requireUser();
  if (!dateKeySchema.safeParse(fromWeek).success || !dateKeySchema.safeParse(toWeek).success) return { ok: false, message: "Semaine invalide" };
  const src = weekStartKey(fromWeek);
  const dst = weekStartKey(toWeek);
  if (src === dst) return { ok: false, message: "Choisissez une autre semaine." };
  const range = (k: string) => ({ gte: fromParisLocal(k), lt: fromParisLocal(addDays(k, 7)) });
  const [source, target] = await Promise.all([
    db.timeEntry.findMany({ where: { userId: user.id, start: range(src), end: { not: null } } }),
    db.timeEntry.count({ where: { userId: user.id, start: range(dst) } }),
  ]);
  if (!source.length) return { ok: false, message: "La semaine source est vide." };
  if (target > 0) return { ok: false, message: "La semaine cible contient déjà des pointages." };
  const shiftDays = Math.round((Date.parse(`${dst}T00:00:00Z`) - Date.parse(`${src}T00:00:00Z`)) / 86_400_000);
  await db.timeEntry.createMany({
    data: source.map((e) => {
      const durationMs = e.end!.getTime() - e.start.getTime();
      const start = fromParisLocal(addDays(dayKey(e.start), shiftDays), timeOfDay(e.start));
      const endLocalDay = addDays(dayKey(e.end!), shiftDays);
      let end = fromParisLocal(endLocalDay, timeOfDay(e.end!));
      if (end <= start) end = new Date(start.getTime() + durationMs);
      return {
        clientId: randomUUID(),
        userId: user.id,
        contractId: e.contractId,
        missionId: e.missionId,
        start,
        end,
        breakMinutes: e.breakMinutes,
        // Pauses avec horaire : décalées comme le début du poste
        breaks: (() => {
          const shift = start.getTime() - e.start.getTime();
          const b = readBreaks(e.breaks);
          return b ? b.map((x) => ({ start: new Date(x.start.getTime() + shift).toISOString(), end: new Date(x.end.getTime() + shift).toISOString() })) : Prisma.DbNull;
        })(),
        kind: e.kind,
        note: e.note,
        source: "DUPLICATE" as const,
      };
    }),
  });
  revalidatePath("/app", "layout");
  return { ok: true, message: `${source.length} pointage(s) copié(s).` };
}

export async function saveExpenseAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = expenseSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  const owned = await db.contract.findFirst({ where: { id: d.contractId, userId: user.id }, select: { id: true } });
  if (!owned) return { error: "Contrat introuvable." };
  if (d.kind === "OTHER" && d.amount == null) return { fieldErrors: { amount: ["Montant requis pour un autre frais"] } };
  await db.expense.create({
    data: {
      clientId: randomUUID(),
      userId: user.id,
      contractId: d.contractId,
      date: new Date(`${d.date}T00:00:00Z`),
      kind: d.kind,
      quantity: d.quantity,
      amount: d.kind === "OTHER" ? d.amount : null,
      note: d.note || null,
    },
  });
  revalidatePath("/app/heures/frais");
  return { ok: true, message: "Frais ajouté." };
}

export async function deleteExpenseAction(formData: FormData) {
  const user = await requireUser();
  await db.expense.deleteMany({ where: { id: String(formData.get("id")), userId: user.id } });
  revalidatePath("/app/heures/frais");
}
