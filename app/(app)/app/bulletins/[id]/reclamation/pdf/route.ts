import { z } from "zod";
import { db } from "@/lib/db";
import { fmt, formatEuro } from "@/lib/format";
import { createDoc } from "@/lib/pdf/doc";
import { claimItems } from "@/lib/payslip/claim";
import { getCurrentUser } from "@/lib/server/dal";
import { isSameOrigin } from "@/lib/server/request";

const form = z.object({
  senderName: z.string().trim().min(1).max(120),
  senderAddress: z.string().trim().max(300).default(""),
  city: z.string().trim().max(80).default(""),
  recipient: z.string().trim().min(1).max(160),
  recipientAddress: z.string().trim().max(300).default(""),
  remarks: z.string().trim().max(1500).default(""),
});

/** Courrier de réclamation pré-rempli (rien n'est enregistré : coordonnées utilisées pour le PDF seulement). */
export async function POST(req: Request, ctx: RouteContext<"/app/bulletins/[id]/reclamation/pdf">) {
  if (!isSameOrigin(req)) return new Response("Origine refusée", { status: 403 });
  const user = await getCurrentUser();
  if (!user) return new Response("Non connecté", { status: 401 });
  const { id } = await ctx.params;
  const parsed = form.safeParse(Object.fromEntries(await req.formData()));
  if (!parsed.success) return new Response("Formulaire incomplet : nom et destinataire sont requis.", { status: 400 });
  const d = parsed.data;
  const p = await db.payslip.findFirst({
    where: { id, userId: user.id },
    include: { contract: true, checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: true } } },
  });
  if (!p) return new Response("Introuvable", { status: 404 });
  const findings = (p.checks[0]?.findings ?? []).map((f) => ({ ...f, expected: f.expected?.toNumber() ?? null, actual: f.actual?.toNumber() ?? null }));
  const { items, total } = claimItems(findings);
  const month = fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1);
  const today = new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

  const doc = await createDoc({ title: `Réclamation — bulletin de ${month}` });
  doc.text(d.senderName, { bold: true });
  if (d.senderAddress) doc.text(d.senderAddress);
  doc.space(24);
  doc.text(d.recipient, { bold: true, align: "right" });
  for (const l of d.recipientAddress.split("\n").filter(Boolean)) doc.text(l, { align: "right" });
  doc.space(20);
  doc.text(`${d.city ? `À ${d.city}, le` : "Le"} ${today}`, { align: "right" });
  doc.space(20);
  doc.text(`Objet : demande de régularisation du bulletin de paie de ${month}`, { bold: true });
  doc.space(14);
  doc.text("Madame, Monsieur,", { gap: 10 });
  doc.text(
    `Après vérification de mon bulletin de paie de ${month}${p.contract ? ` (contrat : ${p.contract.label})` : ""}, j'ai relevé les écarts suivants par rapport aux heures que j'ai effectuées et aux taux figurant sur mes bulletins :`,
    { gap: 8 },
  );
  for (const i of items) {
    doc.text(`•  ${i.label}${i.loss != null ? ` — ${formatEuro(i.loss)} brut` : ""}`, { bold: true, gap: 2 });
    doc.text(`   ${i.explanation}`, { size: 9, muted: true, gap: 6 });
  }
  doc.space(6);
  if (total > 0) doc.text(`Le montant restant dû est estimé à ${formatEuro(total)} brut.`, { gap: 8 });
  if (d.remarks) doc.text(d.remarks, { gap: 8 });
  doc.text(
    "Je vous remercie de bien vouloir procéder à la régularisation de ces éléments sur mon prochain bulletin de paie, ou de m'indiquer les éléments qui justifieraient ces différences. Je joins à ce courrier mon relevé d'heures du mois concerné.",
    { gap: 10 },
  );
  doc.text("Je vous prie d'agréer, Madame, Monsieur, l'expression de mes salutations distinguées.", { gap: 24 });
  doc.text(d.senderName, { bold: true });

  return new Response(new Uint8Array(await doc.save()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="reclamation-${p.periodMonth.toISOString().slice(0, 7)}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
