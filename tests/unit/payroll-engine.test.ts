import { describe, expect, it } from "vitest";
import { combine, computePayroll, grossFromNet, round2, type PayrollInput } from "@/lib/payroll/engine";
import { profileParamsSchema, type ProfileParams } from "@/lib/payroll/profile-schema";
import { countersForMonth, type EntryInput, type PeriodCounters, type TimeRules } from "@/lib/time/compute";
import { fromParisLocal } from "@/lib/time/tz";

/**
 * Les taux ci-dessous sont des valeurs d'exemple propres aux tests, comme celles qu'un
 * utilisateur recopierait depuis son bulletin. Ils ne sont pas utilisés par l'application.
 */
const params = (over: Partial<ProfileParams> = {}): ProfileParams => profileParamsSchema.parse(over);

const zero: PeriodCounters = {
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
};

const counters = (over: Partial<PeriodCounters>): PeriodCounters => ({ ...zero, ...over });

function input(over: Partial<PayrollInput>): PayrollInput {
  return {
    contractType: "CDI",
    params: params(),
    counters: zero,
    expenses: { meals: 0, km: 0, otherAmount: 0 },
    endsInPeriod: false,
    ...over,
  };
}

const find = (r: ReturnType<typeof computePayroll>, code: string) => r.lines.find((l) => l.code === code);

describe("arrondis", () => {
  it("arrondit au centime, demi vers le haut", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(2.675)).toBe(2.68);
    expect(round2(151.67 * 12.1)).toBe(1835.21);
  });
});

describe("heures supplémentaires", () => {
  it("valorise chaque tranche avec la majoration saisie", () => {
    const r = computePayroll(
      input({
        params: params({ hourlyRate: 12 }),
        counters: counters({
          workedMinutes: 46 * 60,
          normalMinutes: 35 * 60,
          overtime: [
            { index: 0, label: "", ratePercent: 25, minutes: 8 * 60 },
            { index: 1, label: "", ratePercent: 50, minutes: 3 * 60 },
          ],
          overtimeUnconfigured: false,
        }),
      }),
    );
    expect(find(r, "BASE_HOURS")!.amount).toBe(420);
    expect(find(r, "OVERTIME_T1")).toMatchObject({ base: 8, rate: 15, amount: 120 });
    expect(find(r, "OVERTIME_T2")).toMatchObject({ base: 3, rate: 18, amount: 54 });
    expect(r.gross).toBe(594);
    expect(r.hoursPaid).toBe(46);
  });

  it("une majoration non saisie rend la tranche non paramétrée (pas de taux deviné)", () => {
    const r = computePayroll(
      input({
        params: params({ hourlyRate: 12 }),
        counters: counters({ normalMinutes: 35 * 60, overtime: [{ index: 0, label: "", ratePercent: null, minutes: 120 }] }),
      }),
    );
    expect(find(r, "OVERTIME_T1")!.status).toBe("UNCONFIGURED");
    expect(r.grossPartial).toBe(true);
    expect(r.gross).toBe(420);
  });

  it("mensualisé : HS calculées sur le taux déduit du salaire saisi", () => {
    const r = computePayroll(
      input({
        params: params({ monthlySalary: 1820, monthlyHours: 151.67 }),
        counters: counters({ normalMinutes: 140 * 60, overtime: [{ index: 0, label: "", ratePercent: 25, minutes: 4 * 60 }] }),
      }),
    );
    expect(find(r, "BASE_SALARY")!.amount).toBe(1820);
    expect(find(r, "OVERTIME_T1")!.rate).toBe(14.9996);
    expect(find(r, "OVERTIME_T1")!.amount).toBe(60);
  });
});

describe("intérim", () => {
  const interim = params({ hourlyRate: 12, ifmPercent: 10, iccpPercent: 10, endOfContractPayment: "MONTHLY" });

  it("IFM sur la rémunération, ICCP sur rémunération + IFM, versées chaque mois", () => {
    const r = computePayroll(input({ contractType: "INTERIM", params: interim, counters: counters({ normalMinutes: 100 * 60 }) }));
    expect(find(r, "IFM")).toMatchObject({ base: 1200, amount: 120 });
    expect(find(r, "ICCP")).toMatchObject({ base: 1320, amount: 132 });
    expect(r.gross).toBe(1452);
  });

  it("versement en fin de mission : différé tant que la mission continue, cumul ensuite", () => {
    const p = { ...interim, endOfContractPayment: "AT_END" as const };
    const during = computePayroll(input({ contractType: "INTERIM", params: p, counters: counters({ normalMinutes: 100 * 60 }) }));
    expect(find(during, "IFM")!.status).toBe("DEFERRED");
    expect(during.gross).toBe(1200);
    const last = computePayroll(
      input({ contractType: "INTERIM", params: p, counters: counters({ normalMinutes: 50 * 60 }), endsInPeriod: true, previousEndOfContractBase: 1200 }),
    );
    expect(find(last, "IFM")).toMatchObject({ base: 1800, amount: 180 });
    expect(find(last, "ICCP")!.amount).toBe(198);
  });

  it("IFM attendue mais taux absent → non paramétrée", () => {
    const r = computePayroll(input({ contractType: "INTERIM", params: params({ hourlyRate: 12 }), counters: counters({ normalMinutes: 600 }) }));
    expect(find(r, "IFM")!.status).toBe("UNCONFIGURED");
    expect(r.unconfigured).toContain("Indemnité de fin de mission");
  });

  it("les primes exclues de l'assiette ne comptent pas dans l'IFM", () => {
    const r = computePayroll(
      input({
        contractType: "INTERIM",
        params: { ...interim, bonuses: [{ id: "b1", label: "Prime de transport", kind: "FIXED", amount: 50, subjectToContributions: false, includedInEndOfContract: false }] },
        counters: counters({ normalMinutes: 100 * 60 }),
      }),
    );
    expect(find(r, "IFM")!.base).toBe(1200);
    expect(r.gross).toBe(1502);
    expect(r.subjectGross).toBe(1452);
  });
});

describe("CDD", () => {
  it("précarité en fin de contrat sur la rémunération cumulée", () => {
    const p = params({ hourlyRate: 13, precarityPercent: 10, iccpPercent: 10 });
    const r = computePayroll(input({ contractType: "CDD", params: p, counters: counters({ normalMinutes: 100 * 60 }), endsInPeriod: true, previousEndOfContractBase: 2600 }));
    expect(find(r, "PRECARITY")).toMatchObject({ base: 3900, amount: 390 });
    expect(find(r, "ICCP")).toMatchObject({ base: 4290, amount: 429 });
    expect(find(r, "IFM")).toBeUndefined();
  });

  it("pas d'indemnité tant que le CDD continue", () => {
    const r = computePayroll(input({ contractType: "CDD", params: params({ hourlyRate: 13, precarityPercent: 10 }), counters: counters({ normalMinutes: 600 }) }));
    expect(find(r, "PRECARITY")!.status).toBe("DEFERRED");
    expect(r.gross).toBe(130);
  });
});

describe("temps partiel", () => {
  it("heures complémentaires majorées par tranche", () => {
    const r = computePayroll(
      input({
        contractType: "TEMPS_PARTIEL",
        params: params({ hourlyRate: 12 }),
        counters: counters({
          normalMinutes: 104 * 60,
          complementary: [
            { index: 0, label: "", ratePercent: 10, minutes: 6 * 60 },
            { index: 1, label: "", ratePercent: 25, minutes: 2 * 60 },
          ],
        }),
      }),
    );
    expect(find(r, "COMPLEMENTARY_T1")).toMatchObject({ rate: 13.2, amount: 79.2 });
    expect(find(r, "COMPLEMENTARY_T2")).toMatchObject({ rate: 15, amount: 30 });
    expect(r.gross).toBe(1357.2);
  });
});

describe("majorations, astreinte, frais", () => {
  it("nuit / dimanche / férié : seule la majoration s'ajoute", () => {
    const r = computePayroll(
      input({
        params: params({ hourlyRate: 12, nightRatePercent: 20, sundayRatePercent: 50, holidayRatePercent: 100, onCallHourlyAmount: 2 }),
        counters: counters({ normalMinutes: 600, nightMinutes: 300, sundayMinutes: 120, holidayMinutes: 60, onCallMinutes: 240 }),
      }),
    );
    expect(find(r, "NIGHT_PREMIUM")).toMatchObject({ base: 5, rate: 2.4, amount: 12 });
    expect(find(r, "SUNDAY_PREMIUM")!.amount).toBe(12);
    expect(find(r, "HOLIDAY_PREMIUM")!.amount).toBe(12);
    expect(find(r, "ON_CALL")!.amount).toBe(8);
  });

  it("frais remboursés hors brut, ajoutés au net payé", () => {
    const r = computePayroll(
      input({
        params: params({ hourlyRate: 10, mealAllowanceAmount: 7.3, kmRate: 0.5, withholdingRatePercent: 0 }),
        counters: counters({ normalMinutes: 600 }),
        expenses: { meals: 3, km: 40, otherAmount: 5 },
      }),
    );
    expect(r.gross).toBe(100);
    expect(r.expensesRefund).toBe(46.9);
    expect(r.netPaid).toBe(146.9);
  });
});

describe("cotisations, net et PAS", () => {
  const contributions: ProfileParams["contributions"] = [
    { id: "a", label: "Cotisation plafonnée", baseKind: "CAPPED", basePercent: null, employeeRate: 6.9, employerRate: 8.55, addBackToTaxable: false },
    { id: "b", label: "Cotisation déplafonnée", baseKind: "GROSS", basePercent: null, employeeRate: 0.4, employerRate: null, addBackToTaxable: false },
    { id: "c", label: "Contribution sur assiette réduite", baseKind: "GROSS_PERCENT", basePercent: 98.25, employeeRate: 2.9, employerRate: null, addBackToTaxable: true },
  ];

  it("applique plafond, assiette réduite et réintègre la part non déductible", () => {
    const r = computePayroll(
      input({ params: params({ monthlySalary: 4500, socialCeilingMonthly: 4000, contributions, withholdingRatePercent: 5 }) }),
    );
    expect(find(r, "CONTRIB:a")).toMatchObject({ base: 4000, amount: 276, employerAmount: 342 });
    expect(find(r, "CONTRIB:b")!.amount).toBe(18);
    expect(find(r, "CONTRIB:c")).toMatchObject({ base: 4421.25, amount: 128.22 });
    expect(r.employeeContributions).toBe(422.22);
    expect(r.netBeforeTax).toBe(4077.78);
    expect(r.taxableNet).toBe(4206);
    expect(r.withholding).toBe(210.3);
    expect(r.netPaid).toBe(3867.48);
  });

  it("plafond manquant → cotisation plafonnée non paramétrée", () => {
    const r = computePayroll(input({ params: params({ monthlySalary: 2000, contributions }) }));
    expect(find(r, "CONTRIB:a")!.status).toBe("UNCONFIGURED");
    expect(find(r, "PAS")!.status).toBe("UNCONFIGURED");
    expect(r.netPaid).toBeNull();
  });

  it("simulateur : inversion net → brut cohérente", () => {
    const p = params({ socialCeilingMonthly: 4000, contributions });
    const gross = grossFromNet(1800, p)!;
    const back = computePayroll(input({ params: { ...p, monthlySalary: gross } })).netBeforeTax;
    expect(Math.abs(back - 1800)).toBeLessThanOrEqual(0.01);
  });
});

describe("profil vide", () => {
  it("rien n'est inventé : tout est non paramétré", () => {
    const r = computePayroll(input({ counters: counters({ normalMinutes: 600, nightMinutes: 60 }) }));
    expect(r.gross).toBe(0);
    expect(r.unconfigured).toEqual(expect.arrayContaining(["Heures normales", "Majoration heures de nuit", "Impôt sur le revenu prélevé à la source"]));
  });
});

describe("mois à cheval et multi-contrats (chaîne complète temps → paie)", () => {
  const rules: TimeRules = {
    weeklyContractHours: 35,
    partTime: false,
    overtimeTiers: [{ fromHours: 35, toHours: null, ratePercent: 25 }],
    complementaryTiers: [],
    nightWindow: null,
    holidayRegion: "STANDARD",
  };
  const entry = (day: string, from: string, to: string): EntryInput => ({ id: `${day}${from}`, start: fromParisLocal(day, from), end: fromParisLocal(day, to), breakMinutes: 0, kind: "NORMAL" });
  // 4 jours en avril (lun-jeu) et 1 jour en mai (vendredi 1er), 9 h par jour = 45 h
  const entries = ["2026-04-27", "2026-04-28", "2026-04-29", "2026-04-30", "2026-05-01"].map((d) => entry(d, "08:00", "17:00"));

  it("les HS de la semaine sont payées sur le mois où elles sont faites", () => {
    const p = params({ hourlyRate: 10, holidayRatePercent: 100 });
    const april = computePayroll(input({ params: p, counters: countersForMonth(entries, rules, 2026, 4).counters }));
    const may = computePayroll(input({ params: p, counters: countersForMonth(entries, rules, 2026, 5).counters }));
    expect(find(april, "OVERTIME_T1")).toMatchObject({ base: 1, amount: 12.5 });
    expect(find(may, "OVERTIME_T1")).toMatchObject({ base: 9, amount: 112.5 });
    expect(find(may, "HOLIDAY_PREMIUM")!.amount).toBe(90);
    // Total des deux bulletins = 35 h normales + 10 h HS + majoration férié
    expect(round2(april.gross + may.gross)).toBe(350 + 125 + 90);
  });

  it("deux contrats le même mois : totaux additionnés, chaque bulletin reste séparé", () => {
    const a = computePayroll(input({ params: params({ hourlyRate: 12, withholdingRatePercent: 0 }), counters: counters({ normalMinutes: 50 * 60 }) }));
    const b = computePayroll(input({ contractType: "INTERIM", params: params({ hourlyRate: 11, ifmPercent: 10, iccpPercent: 10, endOfContractPayment: "MONTHLY", withholdingRatePercent: 0 }), counters: counters({ normalMinutes: 20 * 60 }) }));
    const total = combine([a, b]);
    expect(total.gross).toBe(round2(600 + 220 + 22 + 24.2));
    expect(total.partial).toBe(false);
  });
});
