"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { randomToken, sha256 } from "@/lib/crypto";
import { PAYSLIP_CODE_KEYS } from "@/lib/payslip/codes";
import { audit } from "@/lib/server/audit";
import { CONTENT_TAG } from "@/lib/server/content";
import { requireAdmin } from "@/lib/server/dal";
import { sendTemplatedEmail } from "@/lib/server/mailer";
import { invalidateSettings } from "@/lib/server/settings";
import { reparseAllPayslips } from "@/lib/server/payslips";
import { MOBILE_SETTING_KEY, mobileSettingsSchema } from "@/lib/server/mobile-app";
import { compareVersions } from "@/lib/client-platform";
import { removeStored } from "@/lib/server/storage";
import { SITE } from "@/lib/site";
import type { FormState } from "@/lib/validation/auth";

const reason = z.string().trim().min(10, "Motif obligatoire (10 caractères minimum).").max(500);
const id = z.string().min(1).max(40);

function fail(e: z.ZodError): FormState {
  return { fieldErrors: e.flatten().fieldErrors as Record<string, string[]> };
}

/* ---------- Utilisateurs ---------- */

async function targetFor(adminId: string, userId: string) {
  const u = await db.user.findUnique({ where: { id: userId } });
  if (!u) return { error: "Utilisateur introuvable." } as const;
  if (u.id === adminId) return { error: "Action impossible sur votre propre compte." } as const;
  if (u.role === "SUPER_ADMIN") return { error: "Les comptes administrateurs se gèrent avec le script CLI." } as const;
  return { user: u } as const;
}

export async function setUserStatusAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ userId: id, status: z.enum(["ACTIVE", "SUSPENDED"]), reason }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const t = await targetFor(admin.id, p.data.userId);
  if ("error" in t) return { error: t.error };
  await db.user.update({ where: { id: t.user.id }, data: { status: p.data.status, sessionVersion: { increment: 1 } } });
  await audit(admin, { action: p.data.status === "SUSPENDED" ? "USER_SUSPEND" : "USER_REACTIVATE", targetType: "User", targetId: t.user.id, targetUserId: t.user.id, reason: p.data.reason });
  if (p.data.status === "SUSPENDED") await sendTemplatedEmail("account_suspended", t.user.email, { name: t.user.name ?? "" }).catch(() => undefined);
  revalidatePath(`/admin/utilisateurs/${t.user.id}`);
  return { ok: true, message: p.data.status === "SUSPENDED" ? "Compte suspendu, sessions fermées." : "Compte réactivé." };
}

export async function adminResetPasswordAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ userId: id, reason }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const t = await targetFor(admin.id, p.data.userId);
  if ("error" in t) return { error: t.error };
  const token = randomToken();
  await db.$transaction([
    db.passwordResetToken.create({ data: { userId: t.user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 24 * 3600_000) } }),
    db.user.update({ where: { id: t.user.id }, data: { sessionVersion: { increment: 1 } } }),
  ]);
  await sendTemplatedEmail("admin_password_reset", t.user.email, { name: t.user.name ?? "", resetUrl: `${SITE.url}/reinitialiser/${token}` }).catch(() => undefined);
  await audit(admin, { action: "USER_PASSWORD_RESET", targetType: "User", targetId: t.user.id, targetUserId: t.user.id, reason: p.data.reason });
  return { ok: true, message: "Lien de réinitialisation envoyé (valable 24 h) ; les sessions ouvertes sont fermées." };
}

export async function deleteUserAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ userId: id, reason, confirm: z.literal("SUPPRIMER", { error: "Tapez SUPPRIMER pour confirmer." }) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const t = await targetFor(admin.id, p.data.userId);
  if ("error" in t) return { error: t.error };
  const files = await db.payslip.findMany({ where: { userId: t.user.id }, select: { fileKey: true } });
  await audit(admin, { action: "USER_DELETE", targetType: "User", targetId: t.user.id, targetUserId: t.user.id, reason: p.data.reason, metadata: { payslips: files.length } });
  await db.user.delete({ where: { id: t.user.id } });
  await Promise.all(files.map((f) => removeStored(f.fileKey)));
  revalidatePath("/admin/utilisateurs");
  redirect("/admin/utilisateurs");
}

/* ---------- Contenu ---------- */

const pageSchema = z.object({
  id: z.string().max(40).optional(),
  slug: z.string().trim().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)?$/, "Minuscules, chiffres et tirets").max(160),
  kind: z.enum(["SEO", "BLOG", "LEGAL"]),
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(10).max(320),
  body: z.string().min(1).max(200_000),
  published: z.literal("on").optional(),
});

export async function savePageAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = pageSchema.safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const { id: pid, published, ...data } = p.data;
  const clash = await db.page.findFirst({ where: { slug: data.slug, ...(pid ? { id: { not: pid } } : {}) }, select: { id: true } });
  if (clash) return { fieldErrors: { slug: ["Cette adresse est déjà utilisée."] } };
  const values = { ...data, published: !!published, publishedAt: published ? new Date() : null };
  const page = pid ? await db.page.update({ where: { id: pid }, data: values }) : await db.page.create({ data: values });
  await audit(admin, { action: pid ? "CONTENT_PAGE_UPDATE" : "CONTENT_PAGE_CREATE", targetType: "Page", targetId: page.id, reason: `Contenu : ${page.slug}` });
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenu");
  redirect("/admin/contenu");
}

export async function deletePageAction(fd: FormData) {
  const admin = await requireAdmin();
  const pid = String(fd.get("id") ?? "");
  const page = await db.page.delete({ where: { id: pid } }).catch(() => null);
  if (page) await audit(admin, { action: "CONTENT_PAGE_DELETE", targetType: "Page", targetId: pid, reason: `Contenu : ${page.slug}` });
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenu");
}

export async function saveFaqAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z
    .object({ id: z.string().max(40).optional(), question: z.string().trim().min(5).max(300), answer: z.string().trim().min(5).max(5000), position: z.coerce.number().int().min(0).max(999), published: z.literal("on").optional() })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const { id: fid, published, ...data } = p.data;
  const item = fid ? await db.faqItem.update({ where: { id: fid }, data: { ...data, published: !!published } }) : await db.faqItem.create({ data: { ...data, published: !!published } });
  await audit(admin, { action: "CONTENT_FAQ_SAVE", targetType: "FaqItem", targetId: item.id, reason: "Contenu : FAQ" });
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenu");
  return { ok: true, message: "Question enregistrée." };
}

export async function deleteFaqAction(fd: FormData) {
  const admin = await requireAdmin();
  const fid = String(fd.get("id") ?? "");
  await db.faqItem.deleteMany({ where: { id: fid } });
  await audit(admin, { action: "CONTENT_FAQ_DELETE", targetType: "FaqItem", targetId: fid, reason: "Contenu : FAQ" });
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenu");
}

export async function saveAnnouncementAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z
    .object({
      id: z.string().max(40).optional(),
      title: z.string().trim().min(3).max(160),
      body: z.string().trim().min(3).max(600),
      level: z.enum(["INFO", "SUCCESS", "WARNING"]),
      startsAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      endsAt: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]),
      active: z.literal("on").optional(),
    })
    .safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const d = p.data;
  const data = { title: d.title, body: d.body, level: d.level, startsAt: new Date(`${d.startsAt}T00:00:00Z`), endsAt: d.endsAt ? new Date(`${d.endsAt}T23:59:59Z`) : null, active: !!d.active };
  const a = d.id ? await db.announcement.update({ where: { id: d.id }, data }) : await db.announcement.create({ data });
  await audit(admin, { action: "CONTENT_ANNOUNCEMENT_SAVE", targetType: "Announcement", targetId: a.id, reason: "Contenu : annonce in-app" });
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenu");
  return { ok: true, message: "Annonce enregistrée." };
}

export async function deleteAnnouncementAction(fd: FormData) {
  const admin = await requireAdmin();
  const aid = String(fd.get("id") ?? "");
  await db.announcement.deleteMany({ where: { id: aid } });
  await audit(admin, { action: "CONTENT_ANNOUNCEMENT_DELETE", targetType: "Announcement", targetId: aid, reason: "Contenu : annonce in-app" });
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/contenu");
}

export async function saveEmailTemplateAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ key: z.string().regex(/^[a-z_]{2,60}$/), subject: z.string().trim().min(3).max(200), body: z.string().trim().min(10).max(10_000) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  await db.emailTemplate.upsert({ where: { key: p.data.key }, create: p.data, update: { subject: p.data.subject, body: p.data.body } });
  await audit(admin, { action: "CONTENT_EMAIL_TEMPLATE_SAVE", targetType: "EmailTemplate", targetId: p.data.key, reason: `Modèle d'e-mail : ${p.data.key}` });
  return { ok: true, message: "Modèle enregistré." };
}

/* ---------- Parser ---------- */

const synonymSchema = z.object({
  pattern: z.string().trim().min(2).max(191),
  code: z.enum(PAYSLIP_CODE_KEYS as [string, ...string[]]),
  isRegex: z.literal("on").optional(),
});

export async function saveSynonymAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = synonymSchema.extend({ unrecognizedId: z.string().max(40).optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  if (p.data.isRegex) {
    try {
      new RegExp(p.data.pattern, "i");
    } catch {
      return { fieldErrors: { pattern: ["Expression régulière invalide."] } };
    }
  }
  await db.synonymEntry.upsert({
    where: { pattern_code: { pattern: p.data.pattern, code: p.data.code } },
    create: { pattern: p.data.pattern, code: p.data.code, isRegex: !!p.data.isRegex },
    update: { active: true, isRegex: !!p.data.isRegex },
  });
  if (p.data.unrecognizedId) await db.unrecognizedLabel.updateMany({ where: { id: p.data.unrecognizedId }, data: { resolved: true } });
  await audit(admin, { action: "PARSER_SYNONYM_SAVE", targetType: "SynonymEntry", targetId: p.data.pattern.slice(0, 64), reason: `Synonyme ${p.data.pattern} → ${p.data.code}` });
  revalidatePath("/admin/parser");
  return { ok: true, message: "Synonyme enregistré : il s'applique aux prochaines analyses." };
}

export async function toggleSynonymAction(fd: FormData) {
  const admin = await requireAdmin();
  const sid = String(fd.get("id") ?? "");
  const s = await db.synonymEntry.findUnique({ where: { id: sid } });
  if (!s) return;
  await db.synonymEntry.update({ where: { id: sid }, data: { active: !s.active } });
  await audit(admin, { action: s.active ? "PARSER_SYNONYM_DISABLE" : "PARSER_SYNONYM_ENABLE", targetType: "SynonymEntry", targetId: sid, reason: `Synonyme ${s.pattern} → ${s.code}` });
  revalidatePath("/admin/parser");
}

export async function deleteSynonymAction(fd: FormData) {
  const admin = await requireAdmin();
  const sid = String(fd.get("id") ?? "");
  const s = await db.synonymEntry.delete({ where: { id: sid } }).catch(() => null);
  if (s) await audit(admin, { action: "PARSER_SYNONYM_DELETE", targetType: "SynonymEntry", targetId: sid, reason: `Synonyme ${s.pattern} → ${s.code}` });
  revalidatePath("/admin/parser");
}

export async function dismissUnrecognizedAction(fd: FormData) {
  await requireAdmin();
  await db.unrecognizedLabel.updateMany({ where: { id: String(fd.get("id") ?? "") }, data: { resolved: true } });
  revalidatePath("/admin/parser");
}

export async function reparsePayslipsAction(): Promise<FormState> {
  const admin = await requireAdmin();
  const r = await reparseAllPayslips();
  await audit(admin, { action: "PARSER_REPARSE_ALL", targetType: "Payslip", reason: "Relecture des bulletins avec le dictionnaire actuel", metadata: r });
  revalidatePath("/admin/parser");
  return { ok: true, message: `${r.done} bulletin(s) relu(s) et recontrôlé(s)${r.failed ? `, ${r.failed} en échec` : ""}.` };
}

/* ---------- Système ---------- */

export async function setMaintenanceAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ enabled: z.literal("on").optional(), message: z.string().trim().max(500).default("") }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  const value = { enabled: !!p.data.enabled, message: p.data.message };
  await db.siteSetting.upsert({ where: { key: "maintenance" }, create: { key: "maintenance", value }, update: { value } });
  invalidateSettings();
  await audit(admin, { action: value.enabled ? "SYSTEM_MAINTENANCE_ON" : "SYSTEM_MAINTENANCE_OFF", targetType: "SiteSetting", targetId: "maintenance", reason: value.message || "Mode maintenance" });
  revalidatePath("/admin/systeme");
  return { ok: true, message: value.enabled ? "Mode maintenance activé : le site public répond 503 (l'administration reste accessible)." : "Mode maintenance désactivé." };
}

export async function saveFlagAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ key: z.string().regex(/^[a-z0-9_.-]{2,60}$/, "Minuscules, chiffres, . _ -"), description: z.string().trim().max(300).default(""), enabled: z.literal("on").optional() }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  await db.featureFlag.upsert({ where: { key: p.data.key }, create: { key: p.data.key, description: p.data.description, enabled: !!p.data.enabled }, update: { description: p.data.description, enabled: !!p.data.enabled } });
  invalidateSettings();
  await audit(admin, { action: "SYSTEM_FLAG_SAVE", targetType: "FeatureFlag", targetId: p.data.key, reason: `Flag ${p.data.key} = ${p.data.enabled ? "on" : "off"}` });
  revalidatePath("/admin/systeme");
  return { ok: true, message: "Flag enregistré." };
}

export async function toggleFlagAction(fd: FormData) {
  const admin = await requireAdmin();
  const key = String(fd.get("key") ?? "");
  const f = await db.featureFlag.findUnique({ where: { key } });
  if (!f) return;
  await db.featureFlag.update({ where: { key }, data: { enabled: !f.enabled } });
  invalidateSettings();
  await audit(admin, { action: "SYSTEM_FLAG_TOGGLE", targetType: "FeatureFlag", targetId: key, reason: `Flag ${key} = ${f.enabled ? "off" : "on"}` });
  revalidatePath("/admin/systeme");
}

export async function saveSettingAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const p = z.object({ key: z.string().regex(/^[a-z0-9_.-]{2,60}$/), value: z.string().max(20_000) }).safeParse(Object.fromEntries(fd));
  if (!p.success) return fail(p.error);
  if (p.data.key === "maintenance") return { error: "Utilisez le bloc « Mode maintenance »." };
  let value: unknown;
  try {
    value = JSON.parse(p.data.value);
  } catch {
    return { fieldErrors: { value: ["JSON invalide."] } };
  }
  await db.siteSetting.upsert({ where: { key: p.data.key }, create: { key: p.data.key, value: value as never }, update: { value: value as never } });
  invalidateSettings();
  await audit(admin, { action: "SYSTEM_SETTING_SAVE", targetType: "SiteSetting", targetId: p.data.key, reason: `Paramètre ${p.data.key}` });
  revalidatePath("/admin/systeme");
  return { ok: true, message: "Paramètre enregistré." };
}

/* ---------- Application mobile ---------- */

export async function saveMobileSettingsAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const s = (k: string) => String(fd.get(k) ?? "").trim();
  const p = mobileSettingsSchema.safeParse({
    ios: { minVersion: s("ios.minVersion"), latestVersion: s("ios.latestVersion"), storeUrl: s("ios.storeUrl") },
    android: { minVersion: s("android.minVersion"), latestVersion: s("android.latestVersion"), storeUrl: s("android.storeUrl") },
    updateMessage: s("updateMessage"),
    publicFlags: fd.getAll("publicFlags").map(String),
  });
  if (!p.success) {
    const fieldErrors: Record<string, string[]> = {};
    const where = (path: PropertyKey[]) => `${path[0] === "ios" ? "iOS" : path[0] === "android" ? "Android" : "Message"}${path[1] === "minVersion" ? ", version minimale" : path[1] === "latestVersion" ? ", dernière version" : path[1] === "storeUrl" ? ", lien du store" : ""}`;
    for (const i of p.error.issues) (fieldErrors[i.path.join(".")] ??= []).push(`${where(i.path)} : ${i.message}`);
    return { fieldErrors };
  }
  for (const k of ["ios", "android"] as const) {
    const { minVersion, latestVersion } = p.data[k];
    if (minVersion && latestVersion && compareVersions(minVersion, latestVersion) > 0) return { fieldErrors: { [`${k}.minVersion`]: [`${k === "ios" ? "iOS" : "Android"} : la version minimale dépasse la dernière version.`] } };
  }
  await db.siteSetting.upsert({ where: { key: MOBILE_SETTING_KEY }, create: { key: MOBILE_SETTING_KEY, value: p.data }, update: { value: p.data } });
  invalidateSettings();
  await audit(admin, { action: "SYSTEM_SETTING_SAVE", targetType: "SiteSetting", targetId: MOBILE_SETTING_KEY, reason: "Réglages de l'application mobile" });
  revalidatePath("/admin/application");
  return { ok: true, message: "Réglages de l'application enregistrés." };
}
