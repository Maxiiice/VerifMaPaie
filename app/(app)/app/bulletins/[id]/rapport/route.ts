import { db } from "@/lib/db";
import { fmt, formatEuro, formatNumber } from "@/lib/format";
import { buildReportPdf } from "@/lib/payslip/report-pdf";
import { getCurrentUser } from "@/lib/server/dal";
import { SITE } from "@/lib/site";

/** Rapport de contrôle en PDF (dernier contrôle du bulletin). */
export async function GET(_req: Request, ctx: RouteContext<"/app/bulletins/[id]/rapport">) {
  const user = await getCurrentUser();
  if (!user) return new Response("Non connecté", { status: 401 });
  const { id } = await ctx.params;
  const p = await db.payslip.findFirst({
    where: { id, userId: user.id },
    include: { contract: { select: { label: true, employerName: true } }, checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: true } } },
  });
  const check = p?.checks[0];
  if (!p || !check) return new Response("Introuvable", { status: 404 });

  const month = fmt.month(p.periodMonth.getUTCFullYear(), p.periodMonth.getUTCMonth() + 1);
  const show = (code: string, v: { toNumber(): number } | null) => {
    if (v == null) return "-";
    const n = v.toNumber();
    if (code === "HOURS") return `${formatNumber(n)} h`;
    if (code.startsWith("RATE_CHANGE:")) return formatNumber(n, "auto");
    return formatEuro(n);
  };
  const order = { MISMATCH: 0, MISSING: 1, UNCONFIGURED: 2, OK: 3 } as const;
  const pdf = await buildReportPdf({
    title: `Bulletin de ${month}`,
    subtitle: p.contract ? `${p.contract.label} — ${p.contract.employerName}` : "Bulletin non rattaché à un contrat",
    score: check.score >= 0 ? check.score : null,
    summary: check.summary,
    toleranceLabel: `Tolérance d'arrondi : ${formatEuro(check.toleranceCents / 100)}`,
    generatedAt: new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" }),
    disclaimer: SITE.disclaimer,
    findings: [...check.findings]
      .sort((a, b) => order[a.status] - order[b.status])
      .map((f) => ({ status: f.status, code: f.code, label: f.label, expected: show(f.code, f.expected), actual: show(f.code, f.actual), explanation: f.explanation })),
  });
  const name = `rapport-bulletin-${p.periodMonth.toISOString().slice(0, 7)}.pdf`;
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
