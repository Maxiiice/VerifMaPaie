import { describe, expect, it } from "vitest";
import { computePayroll, type PayrollInput } from "@/lib/payroll/engine";
import { profileParamsSchema, type ProfileParams } from "@/lib/payroll/profile-schema";
import type { CheckLine } from "@/lib/payslip/check";
import { linesToProfile } from "@/lib/payslip/to-profile";
import type { PeriodCounters } from "@/lib/time/compute";

/**
 * Assiettes de cotisations mal déduites d'un bulletin (cas réel : une base de 11 605,27 € pour un brut
 * de 1 654,94 € donnait 556 € de « Complémentaire Tranche » au lieu de 79 €). Taux d'exemple propres aux tests.
 */
const params = (over: Partial<ProfileParams> = {}): ProfileParams => profileParamsSchema.parse(over);

const counters = (over: Partial<PeriodCounters> = {}): PeriodCounters => ({
  workedMinutes: 0,
  normalMinutes: 0,
  overtime: [],
  complementary: [],
  nightMinutes: 0,
  sundayMinutes: 0,
  holidayMinutes: 0,
  onCallMinutes: 0,
  daysWorked: 0,
  overtimeUnconfigured: true,
  ...over,
});

const run = (p: ProfileParams, c: PeriodCounters = counters()) =>
  computePayroll({ contractType: "INTERIM", params: p, counters: c, expenses: { meals: 0, km: 0, otherAmount: 0 }, endsInPeriod: false } satisfies PayrollInput);

const contrib = (id: string, over: Partial<ProfileParams["contributions"][number]>) => ({
  id,
  label: id,
  baseKind: "GROSS" as const,
  basePercent: null,
  employeeRate: 4.795,
  employerRate: null,
  addBackToTaxable: false,
  ...over,
});

const line = (rawLabel: string, code: string, base: number | null, rate: number | null, amount: number | null): CheckLine => ({
  position: 0,
  rawLabel,
  code,
  base,
  rate,
  amount,
  employerRate: null,
  employerAmount: null,
});

const totals = { gross: 1654.94, netBeforeTax: null, netTaxable: null, withholding: null, netPaid: null, hoursPaid: null };

describe("moteur : assiettes de cotisations", () => {
  it("un « % du brut » incohérent (701 %) est calculé sur le brut, avec une note", () => {
    const r = run(params({ monthlySalary: 1654.94, contributions: [contrib("t1", { baseKind: "GROSS_PERCENT", basePercent: 701.25 })] }));
    const l = r.lines.find((x) => x.code === "CONTRIB:t1")!;
    expect(l.base).toBe(1654.94);
    expect(l.amount).toBe(79.35);
    expect(l.note).toContain("incohérente");
  });

  it("une assiette réduite plausible (98,25 %) reste appliquée", () => {
    const r = run(params({ monthlySalary: 2000, contributions: [contrib("csg", { baseKind: "GROSS_PERCENT", basePercent: 98.25, employeeRate: 6.8 })] }));
    expect(r.lines.find((x) => x.code === "CONTRIB:csg")).toMatchObject({ base: 1965, amount: 133.62 });
  });

  it("« sur heures supplémentaires » : assiette = heures sup du mois, nulle sans heures sup", () => {
    const p = params({ hourlyRate: 10, overtimeTiers: [{ fromHours: 35, toHours: null, ratePercent: 25 }], contributions: [contrib("hs", { baseKind: "OVERTIME", employeeRate: 9.7 })] });
    expect(run(p).lines.find((x) => x.code === "CONTRIB:hs")).toMatchObject({ base: 0, amount: 0 });
    const r = run(p, counters({ workedMinutes: 600, normalMinutes: 480, overtime: [{ index: 0, label: "HS 25 %", ratePercent: 25, minutes: 120 }], overtimeUnconfigured: false }));
    const ot = r.lines.filter((x) => x.category === "OVERTIME").reduce((s, x) => s + (x.amount ?? 0), 0);
    expect(ot).toBeGreaterThan(0);
    expect(r.lines.find((x) => x.code === "CONTRIB:hs")!.base).toBe(ot);
  });
});

describe("import du bulletin : assiettes", () => {
  it("base très supérieure au brut → assiette = brut (pas 701 %)", () => {
    const p = linesToProfile([line("Complémentaire Tranche", "CONTRIB", 11605.27, 4.795, -556.47)], totals, params());
    expect(p.contributions[0]).toMatchObject({ baseKind: "GROSS", basePercent: null, employeeRate: 4.795 });
  });

  it("« CSG/CRDS sur H.Supp. » → assiette heures supplémentaires", () => {
    const p = linesToProfile([line("CSG/CRDS sur H.Supp. imposable à l'impôt sur le revenu", "CONTRIB", 125.94, 9.7, -12.22)], totals, params());
    expect(p.contributions[0]).toMatchObject({ baseKind: "OVERTIME", basePercent: null });
  });

  it("corrige une assiette déjà enregistrée à tort", () => {
    const base = params({ contributions: [contrib("tranche", { label: "Complémentaire Tranche", baseKind: "GROSS_PERCENT", basePercent: 701.25 })] });
    const p = linesToProfile([line("Complémentaire Tranche", "CONTRIB", 11605.27, 4.795, -556.47)], totals, base);
    expect(p.contributions).toHaveLength(1);
    expect(p.contributions[0]).toMatchObject({ baseKind: "GROSS", basePercent: null });
  });

  it("IFM ou ICCP payée sur le bulletin → versement chaque mois", () => {
    const p = linesToProfile([line("Indemnité de fin de mission", "IFM", 1654.94, 10, 165.49)], totals, params());
    expect(p.endOfContractPayment).toBe("MONTHLY");
    expect(linesToProfile([], totals, params()).endOfContractPayment).toBe("AT_END");
  });
});
