import "server-only";
import { db } from "@/lib/db";
import { DEFAULT_EMAIL_TEMPLATES, renderTemplate } from "@/lib/email-templates";

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export async function sendTemplatedEmail(key: string, to: string, vars: Record<string, string>) {
  const custom = await db.emailTemplate.findUnique({ where: { key } }).catch(() => null);
  const fallback = DEFAULT_EMAIL_TEMPLATES[key];
  if (!custom && !fallback) throw new Error(`Modèle d'e-mail inconnu : ${key}`);
  const subject = renderTemplate(custom?.subject ?? fallback.subject, vars);
  const text = renderTemplate(custom?.body ?? fallback.body, vars);
  const html = `<div style="font-family:system-ui,sans-serif;line-height:1.55;color:#1c2333">${escapeHtml(text).replace(/\n/g, "<br>")}</div>`;

  const smtp = process.env.SMTP_URL;
  if (!smtp) {
    if (process.env.NODE_ENV !== "production") console.info(`[mail:dev] → ${to} | ${subject}\n${text}`);
    return;
  }
  const nodemailer = await import("nodemailer");
  const transport = nodemailer.createTransport(smtp);
  await transport.sendMail({ from: process.env.MAIL_FROM ?? "VérifMaPaie <no-reply@verifmapaie.fr>", to, subject, text, html });
}
