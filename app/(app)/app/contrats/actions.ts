"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/server/dal";
import { contractSchema, missionSchema } from "@/lib/validation/entries";
import type { FormState } from "@/lib/validation/auth";

function statusFor(start: string, end?: string): "PLANNED" | "ACTIVE" | "ENDED" {
  const today = new Date().toISOString().slice(0, 10);
  if (start > today) return "PLANNED";
  if (end && end < today) return "ENDED";
  return "ACTIVE";
}

export async function saveContractAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = contractSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  const data = {
    type: d.type,
    label: d.label,
    employerName: d.employerName,
    clientCompany: d.clientCompany || null,
    startDate: new Date(`${d.startDate}T00:00:00Z`),
    endDate: d.endDate ? new Date(`${d.endDate}T00:00:00Z`) : null,
    weeklyHours: d.weeklyHours,
    holidayRegion: d.holidayRegion,
    status: statusFor(d.startDate, d.endDate),
  };
  const id = formData.get("id");
  let contractId: string;
  if (typeof id === "string" && id) {
    const owned = await db.contract.findFirst({ where: { id, userId: user.id }, select: { id: true } });
    if (!owned) return { error: "Contrat introuvable." };
    await db.contract.update({ where: { id }, data });
    contractId = id;
  } else {
    const created = await db.contract.create({ data: { ...data, userId: user.id } });
    contractId = created.id;
  }
  revalidatePath("/app", "layout");
  const next = formData.get("next");
  redirect(typeof next === "string" && next.startsWith("/app") ? next : `/app/contrats/${contractId}`);
}

export async function deleteContractAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  await db.contract.deleteMany({ where: { id, userId: user.id } });
  revalidatePath("/app", "layout");
  redirect("/app/contrats");
}

export async function saveMissionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const parsed = missionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const d = parsed.data;
  const owned = await db.contract.findFirst({ where: { id: d.contractId, userId: user.id }, select: { id: true } });
  if (!owned) return { error: "Contrat introuvable." };
  await db.mission.create({
    data: {
      contractId: d.contractId,
      label: d.label,
      clientCompany: d.clientCompany || null,
      location: d.location || null,
      startDate: new Date(`${d.startDate}T00:00:00Z`),
      endDate: d.endDate ? new Date(`${d.endDate}T00:00:00Z`) : null,
    },
  });
  revalidatePath(`/app/contrats/${d.contractId}`);
  return { ok: true, message: "Mission ajoutée." };
}

export async function deleteMissionAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const mission = await db.mission.findFirst({ where: { id, contract: { userId: user.id } } });
  if (mission) {
    await db.mission.delete({ where: { id } });
    revalidatePath(`/app/contrats/${mission.contractId}`);
  }
}
