import "server-only";
import { db } from "@/lib/db";
import { decryptString, encryptString } from "@/lib/crypto";
import { fmt } from "@/lib/format";
import { checkPayslip, type CheckLine } from "@/lib/payslip/check";
import { DEFAULT_SYNONYMS, DEFAULT_SYNONYMS_VERSION } from "@/lib/payslip/codes";
import { extractText, type Extraction } from "@/lib/payslip/extract";
import { parsePayslipText, type PayslipTotals, type SynonymRule } from "@/lib/payslip/parse";
import { expectedForContract } from "./payroll";
import { getDecrypted } from "./storage";
import type { Payslip, PayslipLine } from "@/lib/generated/prisma/client";

const n = (d: { toNumber(): number } | null | undefined) => (d == null ? null : d.toNumber());

export function toCheckLines(lines: PayslipLine[]): CheckLine[] {
  return [...lines]
    .sort((a, b) => a.position - b.position)
    .map((l) => ({
      position: l.position,
      rawLabel: l.rawLabel,
      code: l.code,
      base: n(l.base),
      rate: n(l.rate),
      amount: n(l.amount),
      employerRate: n(l.employerRate),
      employerAmount: n(l.employerAmount),
    }));
}

export function payslipTotals(p: Payslip): PayslipTotals {
  return {
    gross: n(p.grossAmount),
    netBeforeTax: n(p.netBeforeTax),
    netTaxable: null,
    withholding: n(p.withholding),
    netPaid: n(p.netPaid),
    hoursPaid: n(p.hoursPaid),
  };
}

const SYNONYMS_VERSION_KEY = "synonyms_defaults_version";

/**
 * Dictionnaire de synonymes. Les synonymes par défaut sont copiés en base au premier usage, puis à
 * chaque nouvelle version de la liste : seuls les manquants sont ajoutés (les synonymes désactivés ou
 * modifiés dans l'administration restent tels quels).
 */
export async function getSynonymRules(): Promise<SynonymRule[]> {
  const stored = await db.siteSetting.findUnique({ where: { key: SYNONYMS_VERSION_KEY } });
  if (Number(stored?.value ?? 0) < DEFAULT_SYNONYMS_VERSION) {
    await db.synonymEntry.createMany({ data: DEFAULT_SYNONYMS.map((s) => ({ pattern: s.pattern, code: s.code, isRegex: !!s.isRegex })), skipDuplicates: true });
    await db.siteSetting.upsert({
      where: { key: SYNONYMS_VERSION_KEY },
      create: { key: SYNONYMS_VERSION_KEY, value: DEFAULT_SYNONYMS_VERSION },
      update: { value: DEFAULT_SYNONYMS_VERSION },
    });
  }
  return db.synonymEntry.findMany({ where: { active: true }, select: { pattern: true, code: true, isRegex: true } });
}

async function recordUnrecognized(labels: string[]) {
  for (const label of labels.slice(0, 40)) {
    await db.unrecognizedLabel.upsert({
      where: { label },
      create: { label },
      update: { occurrences: { increment: 1 }, lastSeenAt: new Date(), resolved: false },
    });
  }
}

/**
 * Extraction + parsing d'un bulletin stocké, puis contrôle. `keepPeriod` : mois saisi par l'utilisateur.
 * `extracted` : texte déjà extrait (import initial), pour ne pas relancer l'OCR.
 */
export async function analyzePayslip(payslipId: string, keepPeriod: boolean, extracted?: Extraction): Promise<void> {
  const p = await db.payslip.findUniqueOrThrow({ where: { id: payslipId } });
  try {
    const { text, method } = extracted ?? (await extractText(await getDecrypted(p.fileKey), p.mimeType));
    const parsed = parsePayslipText(text, await getSynonymRules());
    const t = parsed.totals;
    const needsReview = parsed.lines.length === 0 || t.gross == null || parsed.lines.some((l) => !l.code);
    await db.$transaction([
      db.payslipLine.deleteMany({ where: { payslipId } }),
      db.payslipLine.createMany({
        data: parsed.lines.map((l) => ({ payslipId, position: l.position, rawLabel: l.rawLabel, code: l.code, base: l.base, rate: l.rate, amount: l.amount, employerRate: l.employerRate, employerAmount: l.employerAmount })),
      }),
      db.payslip.update({
        where: { id: payslipId },
        data: {
          textEnc: encryptString(text),
          parseMethod: method,
          parseStatus: parsed.lines.length === 0 ? "FAILED" : needsReview ? "NEEDS_REVIEW" : "PARSED",
          parseError: parsed.lines.length === 0 ? "Aucune ligne de paie n'a été reconnue dans ce document." : null,
          grossAmount: t.gross,
          netBeforeTax: t.netBeforeTax,
          withholding: t.withholding,
          netPaid: t.netPaid,
          hoursPaid: t.hoursPaid,
          ...(!keepPeriod && parsed.period ? { periodMonth: new Date(`${parsed.period}-01T00:00:00Z`) } : {}),
        },
      }),
    ]);
    await recordUnrecognized(parsed.unrecognized);
  } catch (e) {
    await db.payslip.update({
      where: { id: payslipId },
      data: { parseStatus: "FAILED", parseError: "Le document n'a pas pu être lu. Saisissez les lignes à la main ci-dessous." },
    });
    throw e;
  }
  await runCheck(payslipId);
}

/** Contrôle du bulletin et enregistrement du rapport (on garde les 5 derniers contrôles). */
export async function runCheck(payslipId: string) {
  const p = await db.payslip.findUniqueOrThrow({
    where: { id: payslipId },
    include: { lines: true, user: { select: { toleranceCents: true } }, contract: { include: { profiles: true } } },
  });
  const year = p.periodMonth.getUTCFullYear();
  const month = p.periodMonth.getUTCMonth() + 1;
  const expected = p.contract ? (await expectedForContract(p.contract, year, month)).result : null;
  const prev = p.contractId
    ? await db.payslip.findFirst({
        where: { userId: p.userId, contractId: p.contractId, periodMonth: { lt: p.periodMonth }, id: { not: p.id } },
        orderBy: { periodMonth: "desc" },
        include: { lines: true },
      })
    : null;
  const result = checkPayslip({
    lines: toCheckLines(p.lines),
    totals: payslipTotals(p),
    expected,
    previous: prev ? { lines: toCheckLines(prev.lines), monthLabel: fmt.month(prev.periodMonth.getUTCFullYear(), prev.periodMonth.getUTCMonth() + 1) } : null,
    toleranceCents: p.user.toleranceCents,
  });
  const check = await db.payslipCheck.create({
    data: {
      payslipId,
      score: result.score ?? -1,
      toleranceCents: p.user.toleranceCents,
      summary: result.summary.slice(0, 500),
      findings: {
        createMany: {
          data: result.findings.map((f) => ({
            code: f.code.slice(0, 60),
            status: f.status,
            label: f.label.slice(0, 255),
            expected: f.expected,
            actual: f.actual,
            explanation: f.explanation.slice(0, 600),
          })),
        },
      },
    },
  });
  const old = await db.payslipCheck.findMany({ where: { payslipId }, orderBy: { createdAt: "desc" }, skip: 5, select: { id: true } });
  if (old.length) await db.payslipCheck.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  return check;
}

export async function getPayslipText(p: Payslip): Promise<string | null> {
  return p.textEnc ? decryptString(p.textEnc) : null;
}
