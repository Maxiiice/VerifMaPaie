import { db } from "@/lib/db";
import { groupOf } from "@/lib/payslip/check";
import { codeLabel } from "@/lib/payslip/parse";
import { fail, ok, unauthorized } from "@/lib/server/api";
import { num } from "@/lib/server/api-views";
import { getCurrentUser } from "@/lib/server/dal";

const ORDER = { MISMATCH: 0, MISSING: 1, UNCONFIGURED: 2, OK: 3 } as const;

/** Détail d'un bulletin : totaux lus, lignes et résultat du dernier contrôle. */
export async function GET(_req: Request, ctx: RouteContext<"/api/v1/payslips/[id]">) {
  const user = await getCurrentUser();
  if (!user) return unauthorized();
  const { id } = await ctx.params;
  const p = await db.payslip.findFirst({
    where: { id, userId: user.id },
    include: {
      contract: { select: { id: true, label: true, employerName: true } },
      lines: { orderBy: { position: "asc" } },
      checks: { orderBy: { createdAt: "desc" }, take: 1, include: { findings: true } },
    },
  });
  if (!p) return fail(404, "not_found", "Bulletin introuvable.");
  const check = p.checks[0];
  return ok({
    id: p.id,
    month: p.periodMonth.toISOString().slice(0, 7),
    fileName: p.fileName,
    status: p.parseStatus,
    parseError: p.parseError,
    reviewed: !!p.reviewedAt,
    contract: p.contract,
    totals: { gross: num(p.grossAmount), netBeforeTax: num(p.netBeforeTax), withholding: num(p.withholding), netPaid: num(p.netPaid), hoursPaid: num(p.hoursPaid) },
    lines: p.lines.map((l) => ({
      label: l.rawLabel,
      code: l.code,
      codeLabel: l.code ? codeLabel(l.code) : null,
      base: num(l.base),
      rate: num(l.rate),
      amount: num(l.amount),
      employerAmount: num(l.employerAmount),
    })),
    check: check
      ? {
          score: check.score,
          summary: check.summary,
          createdAt: check.createdAt.toISOString(),
          findings: check.findings
            .map((f) => ({ code: f.code, group: groupOf(f.code), status: f.status, label: f.label, expected: num(f.expected), actual: num(f.actual), explanation: f.explanation }))
            .sort((a, b) => ORDER[a.status] - ORDER[b.status]),
        }
      : null,
  });
}
