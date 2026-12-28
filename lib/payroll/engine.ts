import type { PeriodCounters } from "@/lib/time/compute";
import type { Contribution, ProfileParams } from "./profile-schema";

/**
 * Moteur de paie — fonctions pures, sans accès base ni horloge.
 *
 * Aucun taux n'est codé en dur : tout vient de `ProfileParams` (saisi par l'utilisateur).
 * Une valeur manquante produit une ligne « non paramétrée » (montant null) et n'est jamais devinée.
 * Les montants sont arrondis au centime ligne par ligne, comme sur un bulletin.
 */

export type LineCategory =
  | "BASE"
  | "OVERTIME"
  | "COMPLEMENTARY"
  | "PREMIUM"
  | "ON_CALL"
  | "BONUS"
  | "IFM"
  | "ICCP"
  | "PRECARITY"
  | "CONTRIBUTION"
  | "TAX"
  | "EXPENSE";

export type ExpectedLine = {
  code: string;
  label: string;
  category: LineCategory;
  base: number | null;
  rate: number | null;
  amount: number | null;
  /** Part patronale (cotisations uniquement) */
  employerAmount?: number | null;
  status: "COMPUTED" | "UNCONFIGURED" | "DEFERRED";
  note?: string;
  /** Soumis à cotisations (rémunérations) */
  subject?: boolean;
  /** Entre dans l'assiette IFM/ICCP/précarité */
  endOfContractBase?: boolean;
};

export type PayrollInput = {
  contractType: "INTERIM" | "CDI" | "CDD" | "TEMPS_PARTIEL" | "SAISONNIER" | "APPRENTI";
  params: ProfileParams;
  counters: PeriodCounters;
  expenses: { meals: number; km: number; otherAmount: number };
  /** Le contrat (ou la mission) se termine dans la période */
  endsInPeriod: boolean;
  /**
   * Rémunérations des périodes précédentes du même contrat (assiette des indemnités versées
   * en fin de contrat). Ignoré si les indemnités sont versées chaque mois.
   */
  previousEndOfContractBase?: number;
};

export type PayrollResult = {
  lines: ExpectedLine[];
  gross: number;
  /** Brut incomplet : au moins une rémunération n'a pas pu être calculée */
  grossPartial: boolean;
  subjectGross: number;
  employeeContributions: number;
  employerContributions: number;
  netBeforeTax: number;
  taxableNet: number;
  withholding: number | null;
  expensesRefund: number;
  netPaid: number | null;
  unconfigured: string[];
  hoursPaid: number;
};

/** Arrondi commercial au centime, robuste aux erreurs binaires (1,005 → 1,01). */
export function round2(x: number): number {
  return Math.round(Number((x * 100).toPrecision(15))) / 100;
}

export function round4(x: number): number {
  return Math.round(Number((x * 10000).toPrecision(15))) / 10000;
}

const h = (minutes: number) => round2(minutes / 60);

/** Taux horaire de référence : saisi, sinon déduit du salaire mensualisé saisi. */
export function referenceHourlyRate(p: ProfileParams): number | null {
  if (p.hourlyRate != null) return p.hourlyRate;
  if (p.monthlySalary != null && p.monthlyHours) return round4(p.monthlySalary / p.monthlyHours);
  return null;
}

function line(partial: Omit<ExpectedLine, "status"> & { status?: ExpectedLine["status"] }): ExpectedLine {
  return { status: partial.amount == null ? "UNCONFIGURED" : "COMPUTED", ...partial };
}

function remunerationLines(input: PayrollInput): ExpectedLine[] {
  const { params: p, counters: c } = input;
  const rate = referenceHourlyRate(p);
  const out: ExpectedLine[] = [];
  const rem = { subject: true, endOfContractBase: true };

  // Base
  if (p.monthlySalary != null) {
    out.push(
      line({
        code: "BASE_SALARY",
        label: "Salaire de base",
        category: "BASE",
        base: p.monthlyHours ?? null,
        rate: p.monthlyHours ? round4(p.monthlySalary / p.monthlyHours) : null,
        amount: round2(p.monthlySalary),
        ...rem,
      }),
    );
  } else {
    const base = h(c.normalMinutes);
    out.push(
      line({
        code: "BASE_HOURS",
        label: "Heures normales",
        category: "BASE",
        base,
        rate,
        amount: rate == null ? null : round2(base * rate),
        note: rate == null ? "Taux horaire non paramétré" : undefined,
        ...rem,
      }),
    );
  }

  // Heures complémentaires (temps partiel)
  for (const t of c.complementary) {
    if (t.minutes <= 0) continue;
    const base = h(t.minutes);
    const r = rate != null && t.ratePercent != null ? round4(rate * (1 + t.ratePercent / 100)) : null;
    out.push(
      line({
        code: `COMPLEMENTARY_T${t.index + 1}`,
        label: `Heures complémentaires${t.ratePercent != null ? ` +${t.ratePercent} %` : ""}`,
        category: "COMPLEMENTARY",
        base,
        rate: r,
        amount: r == null ? null : round2(base * r),
        note: r == null ? "Taux horaire ou majoration non paramétré" : undefined,
        ...rem,
      }),
    );
  }

  // Heures supplémentaires par tranche
  for (const t of c.overtime) {
    if (t.minutes <= 0) continue;
    const base = h(t.minutes);
    const r = rate != null && t.ratePercent != null ? round4(rate * (1 + t.ratePercent / 100)) : null;
    out.push(
      line({
        code: `OVERTIME_T${t.index + 1}`,
        label: `Heures supplémentaires${t.ratePercent != null ? ` +${t.ratePercent} %` : ""}`,
        category: "OVERTIME",
        base,
        rate: r,
        amount: r == null ? null : round2(base * r),
        note: r == null ? "Taux horaire ou majoration non paramétré" : undefined,
        ...rem,
      }),
    );
  }

  // Majorations (la base horaire est déjà payée : seule la majoration s'ajoute)
  const premiums: [string, string, number, number | null][] = [
    ["NIGHT_PREMIUM", "Majoration heures de nuit", c.nightMinutes, p.nightRatePercent],
    ["SUNDAY_PREMIUM", "Majoration dimanche", c.sundayMinutes, p.sundayRatePercent],
    ["HOLIDAY_PREMIUM", "Majoration jour férié", c.holidayMinutes, p.holidayRatePercent],
  ];
  for (const [code, label, minutes, pct] of premiums) {
    if (minutes <= 0) continue;
    const base = h(minutes);
    const r = rate != null && pct != null ? round4((rate * pct) / 100) : null;
    out.push(
      line({
        code,
        label: pct != null ? `${label} +${pct} %` : label,
        category: "PREMIUM",
        base,
        rate: r,
        amount: r == null ? null : round2(base * r),
        note: r == null ? "Majoration non paramétrée" : undefined,
        ...rem,
      }),
    );
  }

  if (c.onCallMinutes > 0) {
    const base = h(c.onCallMinutes);
    out.push(
      line({
        code: "ON_CALL",
        label: "Indemnité d'astreinte",
        category: "ON_CALL",
        base,
        rate: p.onCallHourlyAmount,
        amount: p.onCallHourlyAmount == null ? null : round2(base * p.onCallHourlyAmount),
        note: p.onCallHourlyAmount == null ? "Indemnité d'astreinte non paramétrée" : undefined,
        ...rem,
      }),
    );
  }

  // Primes
  for (const b of p.bonuses) {
    const base = b.kind === "FIXED" ? 1 : b.kind === "PER_HOUR" ? h(c.workedMinutes) : c.daysWorked;
    out.push(
      line({
        code: `BONUS:${b.id}`,
        label: b.label,
        category: "BONUS",
        base,
        rate: b.amount,
        amount: b.amount == null ? null : round2(base * b.amount),
        subject: b.subjectToContributions,
        endOfContractBase: b.includedInEndOfContract,
      }),
    );
  }
  return out;
}

function sum(lines: ExpectedLine[], pick: (l: ExpectedLine) => boolean = () => true): number {
  return round2(lines.filter(pick).reduce((s, l) => s + (l.amount ?? 0), 0));
}

/**
 * Au-delà, un « pourcentage du brut » n'est pas une assiette réelle : c'est une base mal lue sur un bulletin
 * (cumul annuel, autre colonne). Seuil de cohérence, pas un taux légal : les assiettes réduites ou majorées
 * (CSG, prévoyance) restent proches du brut.
 */
export const MAX_GROSS_PERCENT = 110;

function contributionBase(c: Contribution, subjectGross: number, overtimePay: number, p: ProfileParams): { base: number | null; note?: string } {
  switch (c.baseKind) {
    case "GROSS":
      return { base: subjectGross };
    case "CAPPED":
      return p.socialCeilingMonthly == null ? { base: null, note: "Plafond non paramétré" } : { base: Math.min(subjectGross, p.socialCeilingMonthly) };
    case "ABOVE_CEILING":
      return p.socialCeilingMonthly == null ? { base: null, note: "Plafond non paramétré" } : { base: Math.max(0, round2(subjectGross - p.socialCeilingMonthly)) };
    case "OVERTIME":
      return { base: overtimePay };
    case "GROSS_PERCENT":
      if (c.basePercent == null) return { base: null, note: "Pourcentage d'assiette non paramétré" };
      if (c.basePercent > MAX_GROSS_PERCENT) {
        return { base: subjectGross, note: `Assiette enregistrée incohérente (${c.basePercent} % du brut) : calculée sur le brut. À corriger dans les taux.` };
      }
      return { base: round2((subjectGross * c.basePercent) / 100) };
  }
}

export function computePayroll(input: PayrollInput): PayrollResult {
  const { params: p } = input;
  const lines = remunerationLines(input);

  // Indemnités de fin de contrat / mission : versées chaque mois, ou à la fin.
  const eocBase = sum(lines, (l) => !!l.endOfContractBase);
  const atEnd = p.endOfContractPayment === "AT_END";
  const payNow = !atEnd || input.endsInPeriod;
  const cumulative = atEnd ? round2(eocBase + (input.previousEndOfContractBase ?? 0)) : eocBase;

  const deferredNote = "Versée en fin de contrat ou de mission";
  const endOfContract = (code: "IFM" | "PRECARITY", label: string, pct: number | null, missing: string) => {
    const amount = pct == null ? null : round2((cumulative * pct) / 100);
    lines.push({
      code,
      label,
      category: code,
      base: cumulative,
      rate: pct,
      amount: payNow ? amount : null,
      status: amount == null ? "UNCONFIGURED" : payNow ? "COMPUTED" : "DEFERRED",
      note: amount == null ? missing : payNow ? undefined : deferredNote,
      subject: true,
    });
  };
  // Intérim : IFM attendue (non paramétrée si le taux manque). Autres contrats : seulement si saisie.
  if (input.contractType === "INTERIM" || p.ifmPercent != null) endOfContract("IFM", "Indemnité de fin de mission", p.ifmPercent, "Taux d'IFM non paramétré");
  // CDD : précarité attendue. Saisonnier et autres : seulement si saisie.
  if (input.contractType === "CDD" || p.precarityPercent != null) endOfContract("PRECARITY", "Indemnité de précarité", p.precarityPercent, "Taux de précarité non paramétré");

  const iccpRelevant = ["INTERIM", "CDD", "SAISONNIER"].includes(input.contractType) || p.iccpPercent != null;
  if (iccpRelevant) {
    const base = round2(cumulative + (p.ifmPercent != null ? round2((cumulative * p.ifmPercent) / 100) : 0) + (p.precarityPercent != null ? round2((cumulative * p.precarityPercent) / 100) : 0));
    const amount = p.iccpPercent == null ? null : round2((base * p.iccpPercent) / 100);
    lines.push({
      code: "ICCP",
      label: "Indemnité compensatrice de congés payés",
      category: "ICCP",
      base,
      rate: p.iccpPercent,
      amount: payNow ? amount : null,
      status: amount == null ? "UNCONFIGURED" : payNow ? "COMPUTED" : "DEFERRED",
      note: amount == null ? "Taux d'ICCP non paramétré" : payNow ? undefined : deferredNote,
      subject: true,
    });
  }

  const remuneration = lines.filter((l) => l.category !== "CONTRIBUTION");
  const gross = sum(remuneration);
  const grossPartial = remuneration.some((l) => l.status === "UNCONFIGURED");
  const subjectGross = sum(remuneration, (l) => l.subject !== false);
  const overtimePay = sum(remuneration, (l) => l.category === "OVERTIME" || l.category === "COMPLEMENTARY");

  // Cotisations salariales (et patronales pour information)
  let employee = 0;
  let employer = 0;
  let addBack = 0;
  for (const c of p.contributions) {
    const { base, note } = contributionBase(c, subjectGross, overtimePay, p);
    const amount = base == null || c.employeeRate == null ? null : round2((base * c.employeeRate) / 100);
    const employerAmount = base == null || c.employerRate == null ? null : round2((base * c.employerRate) / 100);
    lines.push({
      code: `CONTRIB:${c.id}`,
      label: c.label,
      category: "CONTRIBUTION",
      base,
      rate: c.employeeRate,
      amount,
      employerAmount,
      status: amount == null && employerAmount == null ? "UNCONFIGURED" : "COMPUTED",
      note,
    });
    employee += amount ?? 0;
    employer += employerAmount ?? 0;
    if (c.addBackToTaxable) addBack += amount ?? 0;
  }
  employee = round2(employee);
  employer = round2(employer);

  const netBeforeTax = round2(gross - employee);
  const taxableNet = round2(netBeforeTax + addBack);
  const withholding = p.withholdingRatePercent == null ? null : round2((taxableNet * p.withholdingRatePercent) / 100);
  lines.push({
    code: "PAS",
    label: "Impôt sur le revenu prélevé à la source",
    category: "TAX",
    base: taxableNet,
    rate: p.withholdingRatePercent,
    amount: withholding,
    status: withholding == null ? "UNCONFIGURED" : "COMPUTED",
    note: withholding == null ? "Taux de prélèvement non paramétré" : undefined,
  });

  // Frais remboursés (hors brut)
  const exp = input.expenses;
  let expensesRefund = exp.otherAmount;
  if (exp.meals > 0) {
    const amount = p.mealAllowanceAmount == null ? null : round2(exp.meals * p.mealAllowanceAmount);
    lines.push(line({ code: "MEAL_ALLOWANCE", label: "Indemnités de panier", category: "EXPENSE", base: exp.meals, rate: p.mealAllowanceAmount, amount, note: amount == null ? "Montant du panier non paramétré" : undefined }));
    expensesRefund += amount ?? 0;
  }
  if (exp.km > 0) {
    const amount = p.kmRate == null ? null : round2(exp.km * p.kmRate);
    lines.push(line({ code: "KM_ALLOWANCE", label: "Indemnités kilométriques", category: "EXPENSE", base: exp.km, rate: p.kmRate, amount, note: amount == null ? "Indemnité kilométrique non paramétrée" : undefined }));
    expensesRefund += amount ?? 0;
  }
  if (exp.otherAmount > 0) {
    lines.push(line({ code: "OTHER_EXPENSES", label: "Autres frais", category: "EXPENSE", base: null, rate: null, amount: round2(exp.otherAmount) }));
  }
  expensesRefund = round2(expensesRefund);

  const netPaid = withholding == null ? null : round2(netBeforeTax - withholding + expensesRefund);
  const unconfigured = lines.filter((l) => l.status === "UNCONFIGURED").map((l) => l.label);
  const c = input.counters;
  const hoursPaid = round2(
    (p.monthlySalary != null && p.monthlyHours != null ? p.monthlyHours * 60 : c.normalMinutes) / 60 +
      [...c.overtime, ...c.complementary].reduce((s, t) => s + t.minutes, 0) / 60,
  );

  return {
    lines,
    gross,
    grossPartial,
    subjectGross,
    employeeContributions: employee,
    employerContributions: employer,
    netBeforeTax,
    taxableNet,
    withholding,
    expensesRefund,
    netPaid,
    unconfigured,
    hoursPaid,
  };
}

/** Plusieurs contrats sur un même mois : addition des totaux (chaque employeur émet son bulletin). */
export function combine(results: PayrollResult[]) {
  const s = (f: (r: PayrollResult) => number | null) => round2(results.reduce((acc, r) => acc + (f(r) ?? 0), 0));
  return {
    gross: s((r) => r.gross),
    netBeforeTax: s((r) => r.netBeforeTax),
    withholding: s((r) => r.withholding),
    netPaid: s((r) => r.netPaid),
    partial: results.some((r) => r.grossPartial || r.netPaid == null),
  };
}

const NO_TIME: PeriodCounters = { workedMinutes: 0, normalMinutes: 0, overtime: [], complementary: [], nightMinutes: 0, sundayMinutes: 0, holidayMinutes: 0, onCallMinutes: 0, daysWorked: 0, overtimeUnconfigured: false };

/** Paie d'un salaire mensuel brut donné, avec les cotisations et le taux de PAS du profil (simulateur). */
export function payFromGross(gross: number, p: ProfileParams): PayrollResult {
  return computePayroll({
    contractType: "CDI",
    params: { ...p, monthlySalary: round2(gross), monthlyHours: null, hourlyRate: null, bonuses: [], ifmPercent: null, iccpPercent: null, precarityPercent: null },
    counters: NO_TIME,
    expenses: { meals: 0, km: 0, otherAmount: 0 },
    endsInPeriod: false,
  });
}

/**
 * Inversion net → brut pour le simulateur : le net avant PAS est linéaire par morceaux en fonction
 * du brut (plafond) ; on résout par dichotomie avec les cotisations saisies.
 */
export function grossFromNet(targetNetBeforeTax: number, p: ProfileParams): number | null {
  if (!p.contributions.length) return null;
  let lo = 0;
  let hi = Math.max(1, targetNetBeforeTax * 3);
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (payFromGross(mid, p).netBeforeTax < targetNetBeforeTax) lo = mid;
    else hi = mid;
  }
  return round2(hi);
}
