import { db } from "@/lib/db";
import { fail, ok, unauthorized } from "@/lib/server/api";
import { num } from "@/lib/server/api-views";
import { getCurrentUser } from "@/lib/server/dal";
import { createPayslipFromUpload } from "@/lib/server/payslip-upload";

/** Bulletins déposés, du plus récent au plus ancien, avec le score du dernier contrôle. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const rows = await db.payslip.findMany({
    where: { userId: user.id },
    orderBy: [{ periodMonth: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      periodMonth: true,
      parseStatus: true,
      grossAmount: true,
      netPaid: true,
      createdAt: true,
      contract: { select: { id: true, label: true } },
      checks: { orderBy: { createdAt: "desc" }, take: 1, select: { score: true, summary: true, findings: { select: { status: true } } } },
    },
    take: 200,
  });
  return ok({
    payslips: rows.map((p) => {
      const check = p.checks[0];
      return {
        id: p.id,
        month: p.periodMonth.toISOString().slice(0, 7),
        status: p.parseStatus,
        contract: p.contract,
        gross: num(p.grossAmount),
        netPaid: num(p.netPaid),
        score: check?.score ?? null,
        summary: check?.summary ?? null,
        issues: check ? check.findings.filter((f) => f.status === "MISMATCH" || f.status === "MISSING").length : null,
        createdAt: p.createdAt.toISOString(),
      };
    }),
  });
}

/** Dépôt d'un bulletin (multipart : file, contractId, month). Renvoie l'identifiant pour afficher le résultat. */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const form = await req.formData().catch(() => null);
  if (!form) return fail(400, "invalid", "Envoi invalide.");
  const r = await createPayslipFromUpload(user.id, form.get("file"), String(form.get("contractId") ?? ""), String(form.get("month") ?? ""), "/api/v1/payslips");
  if (!r.ok) return fail(r.error.startsWith("Trop") ? 429 : 400, "invalid", r.error, r.field ? { fieldErrors: { [r.field]: [r.error] } } : undefined);
  return ok({ id: r.id }, 201);
}
