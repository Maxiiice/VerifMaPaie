import { describe, expect, it } from "vitest";
import { computePayroll, type PayrollResult } from "@/lib/payroll/engine";
import { profileParamsSchema, type ProfileParams } from "@/lib/payroll/profile-schema";
import { checkPayslip, labelSimilarity, type CheckLine } from "@/lib/payslip/check";
import { linesToProfile } from "@/lib/payslip/to-profile";
import type { PayslipTotals } from "@/lib/payslip/parse";
import type { PeriodCounters } from "@/lib/time/compute";

/** Taux d'exemple propres aux tests (comme recopiés depuis un bulletin), jamais utilisés par l'app. */
const params = (over: Partial<ProfileParams> = {}): ProfileParams =>
  profileParamsSchema.parse({
    hourlyRate: 12.5,
    overtimeTiers: [{ fromHours: 35, toHours: 43, ratePercent: 25 }],
    ifmPercent: 10,
    iccpPercent: 10,
    endOfContractPayment: "MONTHLY",
    socialCeilingMonthly: 4000,
    contributions: [
      { id: "ss", label: "Sécurité sociale plafonnée", baseKind: "CAPPED", employeeRate: 6.9, employerRate: 8.55 },
      { id: "csg", label: "CSG non déductible", baseKind: "GROSS_PERCENT", basePercent: 98.25, employeeRate: 2.9, addBackToTaxable: true },
    ],
    withholdingRatePercent: 4.5,
    ...over,
  });

const counters: PeriodCounters = {
  workedMinutes: 9100 + 480,
  normalMinutes: 9100,
  overtime: [{ index: 0, label: "", ratePercent: 25, minutes: 480 }],
  complementary: [],
  nightMinutes: 0,
  sundayMinutes: 0,
  holidayMinutes: 0,
  onCallMinutes: 0,
  daysWorked: 21,
  overtimeUnconfigured: false,
};

const expectedFor = (p: ProfileParams) =>
  computePayroll({ contractType: "INTERIM", params: p, counters, expenses: { meals: 0, km: 0, otherAmount: 0 }, endsInPeriod: false });

const LABELS: Record<string, [string, string]> = {
  BASE_HOURS: ["BASE_HOURS", "Heures normales"],
  OVERTIME_T1: ["OVERTIME", "Heures supplémentaires 25 %"],
  IFM: ["IFM", "Indemnité de fin de mission"],
  ICCP: ["ICCP", "Indemnité compensatrice de congés payés"],
  PAS: ["PAS", "Impôt sur le revenu prélevé à la source"],
};

/** Bulletin « parfait » : reproduit exactement la paie attendue. */
function payslipFrom(r: PayrollResult): { lines: CheckLine[]; totals: PayslipTotals } {
  const lines: CheckLine[] = r.lines
    .filter((l) => l.amount != null)
    .map((l, i) => {
      const [code, rawLabel] = l.code.startsWith("CONTRIB:") ? ["CONTRIB", l.label] : (LABELS[l.code] ?? [l.code, l.label]);
      return { position: i, rawLabel, code, base: l.base, rate: l.rate, amount: l.amount, employerRate: null, employerAmount: l.employerAmount ?? null };
    });
  return {
    lines,
    totals: { gross: r.gross, netBeforeTax: r.netBeforeTax, netTaxable: r.taxableNet, withholding: r.withholding, netPaid: r.netPaid, hoursPaid: null },
  };
}

const run = (lines: CheckLine[], totals: PayslipTotals, expected: PayrollResult | null, extra: Partial<Parameters<typeof checkPayslip>[0]> = {}) =>
  checkPayslip({ lines, totals, expected, toleranceCents: 5, ...extra });

const mutate = (lines: CheckLine[], code: string, patch: Partial<CheckLine>) => lines.map((l) => (l.code === code ? { ...l, ...patch } : l));

describe("bulletin conforme", () => {
  const expected = expectedFor(params());
  const { lines, totals } = payslipFrom(expected);
  const r = run(lines, totals, expected);

  it("tous les contrôles sont OK, score 100", () => {
    expect(r.findings.filter((f) => f.status !== "OK")).toEqual([]);
    expect(r.score).toBe(100);
    expect(r.counts.OK).toBeGreaterThan(10);
  });

  it("compare les heures payées aux heures pointées", () => {
    expect(r.findings.find((f) => f.code === "HOURS")).toMatchObject({ status: "OK", expected: 159.67, actual: 159.67 });
  });
});

describe("écarts détectés", () => {
  const expected = expectedFor(params());
  const base = payslipFrom(expected);

  it("HS payées avec une mauvaise majoration : écart en défaveur + taux expliqué", () => {
    const lines = mutate(base.lines, "OVERTIME", { rate: 13.75, amount: 110 });
    const f = run(lines, base.totals, expected).findings.find((x) => x.code === "EXPECTED:OVERTIME_T1");
    expect(f?.status).toBe("MISMATCH");
    expect(f?.explanation).toContain("en votre défaveur");
    expect(f?.explanation).toContain("13,75 au lieu de 15,625");
  });

  it("ligne d'IFM absente : manquante", () => {
    const lines = base.lines.filter((l) => l.code !== "IFM");
    const f = run(lines, base.totals, expected).findings.find((x) => x.code === "EXPECTED:IFM");
    expect(f).toMatchObject({ status: "MISSING", expected: 202.09 });
  });

  it("base × taux ≠ montant : écart de calcul, sauf sous la tolérance", () => {
    const wrong = mutate(base.lines, "BASE_HOURS", { amount: 1890 });
    expect(run(wrong, base.totals, null).findings.find((f) => f.code === "ARITH:0")?.status).toBe("MISMATCH");
    const rounding = mutate(base.lines, "BASE_HOURS", { amount: 1895.91 });
    expect(run(rounding, base.totals, null).findings.find((f) => f.code === "ARITH:0")?.status).toBe("OK");
    expect(run(rounding, base.totals, null, { toleranceCents: 1 }).findings.find((f) => f.code === "ARITH:0")?.status).toBe("MISMATCH");
  });

  it("la somme des lignes ne correspond pas au brut affiché", () => {
    const f = run(base.lines, { ...base.totals, gross: (base.totals.gross ?? 0) + 50 }, expected).findings.find((x) => x.code === "SUM_GROSS");
    expect(f?.status).toBe("MISMATCH");
  });

  it("net payé ≠ net avant impôt − PAS", () => {
    const f = run(base.lines, { ...base.totals, netPaid: (base.totals.netPaid ?? 0) - 20 }, expected).findings.find((x) => x.code === "SUM_NET_PAID");
    expect(f?.status).toBe("MISMATCH");
  });

  it("heures payées inférieures aux heures pointées", () => {
    const lines = mutate(base.lines, "BASE_HOURS", { base: 140, amount: 1750 });
    const f = run(lines, base.totals, expected).findings.find((x) => x.code === "HOURS");
    expect(f?.status).toBe("MISMATCH");
    expect(f?.explanation).toContain("il manque");
  });

  it("taux modifié par rapport au bulletin précédent", () => {
    const previous = { lines: mutate(base.lines, "PAS", { rate: 3.2 }), monthLabel: "février 2026" };
    const f = run(base.lines, base.totals, expected, { previous }).findings.find((x) => x.code === "RATE_CHANGE:PAS");
    expect(f).toMatchObject({ status: "MISMATCH", expected: 3.2, actual: 4.5 });
    expect(f?.explanation).toContain("février 2026");
  });

  it("les retenues imprimées en négatif sont comprises", () => {
    const lines = base.lines.map((l) => (l.code === "CONTRIB" || l.code === "PAS" ? { ...l, amount: -(l.amount ?? 0) } : l));
    const r = run(lines, base.totals, expected);
    expect(r.findings.filter((f) => f.status !== "OK")).toEqual([]);
  });
});

describe("paramètres manquants et absence de contrat", () => {
  it("un taux non paramétré n'est pas contrôlé et ne pèse pas dans le score", () => {
    const expected = expectedFor(params({ iccpPercent: null }));
    const { lines, totals } = payslipFrom(expectedFor(params()));
    const r = run(lines, totals, expected);
    expect(r.findings.find((f) => f.code === "EXPECTED:ICCP")?.status).toBe("UNCONFIGURED");
    expect(r.counts.UNCONFIGURED).toBe(1);
  });

  it("sans contrat : seulement les contrôles internes au bulletin", () => {
    const { lines, totals } = payslipFrom(expectedFor(params()));
    const r = run(lines, totals, null);
    expect(r.findings.some((f) => f.code.startsWith("EXPECTED:") || f.code === "HOURS")).toBe(false);
    expect(r.score).toBe(100);
  });

  it("rien à contrôler : score nul et message d'aide", () => {
    const r = run([], { gross: null, netBeforeTax: null, netTaxable: null, withholding: null, netPaid: null, hoursPaid: null }, null);
    expect(r.score).toBeNull();
    expect(r.summary).toContain("Rien n'a pu être contrôlé");
  });
});

describe("préremplissage du profil depuis le bulletin", () => {
  it("reprend les taux lus et garde le reste", () => {
    const { lines, totals } = payslipFrom(expectedFor(params()));
    const empty = profileParamsSchema.parse({ overtimeTiers: [{ fromHours: 35, toHours: null, ratePercent: null }], kmRate: 0.3 });
    const p = linesToProfile(lines, totals, empty);
    expect(p).toMatchObject({ hourlyRate: 12.5, ifmPercent: 10, iccpPercent: 10, withholdingRatePercent: 4.5, kmRate: 0.3 });
    expect(p.overtimeTiers[0].ratePercent).toBe(25);
    const ss = p.contributions.find((c) => c.label === "Sécurité sociale plafonnée");
    expect(ss).toMatchObject({ baseKind: "CAPPED", employeeRate: 6.9 });
    const csg = p.contributions.find((c) => c.label === "CSG non déductible");
    expect(csg).toMatchObject({ baseKind: "GROSS_PERCENT", basePercent: 98.25, addBackToTaxable: true });
  });

  it("met à jour une cotisation existante au lieu de la dupliquer", () => {
    const { lines, totals } = payslipFrom(expectedFor(params()));
    const changed = mutate(lines, "PAS", {}).map((l) => (l.rawLabel === "Sécurité sociale plafonnée" ? { ...l, rate: 7 } : l));
    const p = linesToProfile(changed, totals, params());
    expect(p.contributions.filter((c) => c.label === "Sécurité sociale plafonnée")).toHaveLength(1);
    expect(p.contributions.find((c) => c.id === "ss")?.employeeRate).toBe(7);
  });

  it("ressemblance de libellés", () => {
    expect(labelSimilarity("Sécurité sociale plafonnée", "SECURITE SOCIALE - PLAFONNEE")).toBe(1);
    expect(labelSimilarity("CSG déductible", "CSG non déductible")).toBeCloseTo(2 / 3);
  });
});

describe("mois sans pointage", () => {
  it("ne compare pas à une paie attendue vide", () => {
    const empty = computePayroll({
      contractType: "INTERIM",
      params: params(),
      counters: { ...counters, workedMinutes: 0, normalMinutes: 0, overtime: [], daysWorked: 0 },
      expenses: { meals: 0, km: 0, otherAmount: 0 },
      endsInPeriod: false,
    });
    const { lines, totals } = payslipFrom(expectedFor(params()));
    const r = run(lines, totals, empty);
    expect(r.findings.find((f) => f.code === "EXPECTED:NO_HOURS")?.status).toBe("UNCONFIGURED");
    expect(r.findings.some((f) => f.status === "MISMATCH" || f.status === "MISSING")).toBe(false);
  });
});

import { claimItems } from "@/lib/payslip/claim";

describe("courrier de réclamation", () => {
  it("ne retient que les écarts défavorables et chiffre le manque à gagner", () => {
    const r = claimItems([
      { code: "EXPECTED:BASE_HOURS", status: "MISMATCH", label: "Heures normales", expected: 100, actual: 95, explanation: "" },
      { code: "EXPECTED:IFM", status: "MISSING", label: "IFM", expected: 10, actual: null, explanation: "" },
      { code: "EXPECTED:CONTRIB:ss", status: "MISMATCH", label: "SS", expected: 6.9, actual: 7.4, explanation: "" },
      { code: "EXPECTED:OVERTIME_T1", status: "MISMATCH", label: "HS", expected: 50, actual: 60, explanation: "" },
      { code: "HOURS", status: "MISMATCH", label: "Heures", expected: 10, actual: 8, explanation: "" },
      { code: "ARITH:0", status: "MISMATCH", label: "Calcul", expected: 1, actual: 2, explanation: "" },
      { code: "EXPECTED:ICCP", status: "OK", label: "ICCP", expected: 5, actual: 5, explanation: "" },
    ]);
    expect(r.items.map((i) => i.label)).toEqual(["Heures normales", "IFM", "SS", "Heures"]);
    expect(r.total).toBe(15.5);
  });
});
