import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { computePayroll, type ExpectedLine } from "@/lib/payroll/engine";
import { profileParamsSchema, type ProfileParams } from "@/lib/payroll/profile-schema";
import { samplePayslipPdf, type SampleRow } from "@/lib/payslip/sample-pdf";
import { addDays, fromParisLocal, isoWeekday, todayKey } from "@/lib/time/tz";
import { analyzePayslip } from "./payslips";
import { expectedForContract } from "./payroll";
import { putEncrypted } from "./storage";

/**
 * Données FICTIVES pour le mode démo et le seed : un contrat, un profil de paie, deux mois de pointages
 * et un bulletin comportant une erreur volontaire (heures supplémentaires majorées à 10 % au lieu de 25 %).
 * Les taux ci-dessous sont des exemples, comme un utilisateur les recopierait depuis son bulletin :
 * l'application elle-même n'en utilise aucun par défaut.
 */

export type SampleKind = "INTERIM" | "CDI" | "CDD";

const contributions = [
  { id: "ss-plaf", label: "Sécurité sociale plafonnée", baseKind: "CAPPED", employeeRate: 6.9, employerRate: 8.55 },
  { id: "ss-deplaf", label: "Sécurité sociale déplafonnée", baseKind: "GROSS", employeeRate: 0.4, employerRate: 2.02 },
  { id: "retraite-t1", label: "Retraite complémentaire T1", baseKind: "CAPPED", employeeRate: 4.01, employerRate: 6.01 },
  { id: "csg-ded", label: "CSG déductible", baseKind: "GROSS_PERCENT", basePercent: 98.25, employeeRate: 6.8 },
  { id: "csg-nd", label: "CSG/CRDS non déductible", baseKind: "GROSS_PERCENT", basePercent: 98.25, employeeRate: 2.9, addBackToTaxable: true },
] as const;

function exampleParams(kind: SampleKind): ProfileParams {
  const common = {
    overtimeTiers: [
      { fromHours: 35, toHours: 43, ratePercent: 25 },
      { fromHours: 43, toHours: null, ratePercent: 50 },
    ],
    nightWindow: { start: "21:00", end: "06:00" },
    nightRatePercent: 20,
    sundayRatePercent: 50,
    socialCeilingMonthly: 4005,
    contributions: contributions.map((c) => ({ ...c })),
    mealAllowanceAmount: 5.2,
    kmRate: 0.35,
  };
  if (kind === "CDI") return profileParamsSchema.parse({ ...common, monthlySalary: 2150, monthlyHours: 151.67, withholdingRatePercent: 3.6, paidLeaveDaysPerMonth: 2.08, rttDaysPerMonth: 0.5 });
  if (kind === "CDD") return profileParamsSchema.parse({ ...common, hourlyRate: 13.1, precarityPercent: 10, iccpPercent: 10, endOfContractPayment: "AT_END", withholdingRatePercent: 2.1 });
  return profileParamsSchema.parse({ ...common, hourlyRate: 12.6, ifmPercent: 10, iccpPercent: 10, endOfContractPayment: "MONTHLY", withholdingRatePercent: 2.4 });
}

const CONTRACTS: Record<SampleKind, { label: string; employerName: string; clientCompany: string | null }> = {
  INTERIM: { label: "Intérim — plateforme logistique", employerName: "Agence Exemple Intérim", clientCompany: "Logistique Exemple" },
  CDI: { label: "CDI — atelier", employerName: "Exemple Industrie", clientCompany: null },
  CDD: { label: "CDD — saison accueil", employerName: "Exemple Tourisme", clientCompany: null },
};

/** Libellés « comme sur un bulletin » pour les lignes du moteur de paie. */
function rowLabel(l: ExpectedLine): string {
  if (l.code.startsWith("OVERTIME_T")) return `Heures supplémentaires ${l.code === "OVERTIME_T1" ? 25 : 50} %`;
  if (l.code === "NIGHT_PREMIUM") return "Majoration heures de nuit";
  if (l.code === "MEAL_ALLOWANCE") return "Indemnités de panier";
  return l.label;
}

const monthStart = (key: string, delta: number) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01` };
};

export async function createSampleData(userId: string, kind: SampleKind, opts: { withPayslip?: boolean; today?: string } = {}) {
  const today = opts.today ?? todayKey();
  const start = monthStart(today, -2);
  const contract = await db.contract.create({
    data: {
      userId,
      type: kind,
      ...CONTRACTS[kind],
      startDate: new Date(`${start.key}T00:00:00Z`),
      endDate: kind === "CDI" ? null : new Date(`${monthStart(today, 3).key}T00:00:00Z`),
      weeklyHours: 35,
      status: "ACTIVE",
      color: kind === "INTERIM" ? "marker" : kind === "CDI" ? "ok" : "missing",
    },
  });
  await db.payProfile.create({
    data: { contractId: contract.id, effectiveFrom: contract.startDate, params: exampleParams(kind), source: "MANUAL", validatedAt: new Date() },
  });

  // Pointages : semaines de 40 h (5 h supplémentaires), un vendredi soir de nuit par mois, paniers repas.
  const entries: { start: Date; end: Date; breakMinutes: number; kind: "NORMAL" | "NIGHT"; dayKey: string }[] = [];
  for (let d = start.key; d < today; d = addDays(d, 1)) {
    const wd = isoWeekday(d);
    if (wd > 5) continue;
    const late = wd === 5 && Number(d.slice(8)) <= 7;
    const s = late ? "14:00" : wd === 1 ? "07:30" : "08:00";
    const e = late ? "22:30" : wd === 1 ? "16:00" : "16:30";
    entries.push({ start: fromParisLocal(d, s), end: fromParisLocal(d, e), breakMinutes: 30, kind: "NORMAL", dayKey: d });
  }
  await db.timeEntry.createMany({
    data: entries.map((e) => ({ clientId: randomUUID(), userId, contractId: contract.id, start: e.start, end: e.end, breakMinutes: e.breakMinutes, kind: e.kind, source: "MANUAL" as const })),
  });
  await db.expense.createMany({
    data: entries
      .filter((_, i) => i % 2 === 0)
      .map((e) => ({ clientId: randomUUID(), userId, contractId: contract.id, date: new Date(`${e.dayKey}T00:00:00Z`), kind: "MEAL" as const, quantity: 1 })),
  });

  if (opts.withPayslip === false) return contract;

  // Bulletin du mois précédent, avec une erreur volontaire : HS « 25 % » payées avec 10 % de majoration.
  const prev = monthStart(today, -1);
  const full = await db.contract.findUniqueOrThrow({ where: { id: contract.id }, include: { profiles: true } });
  const { input } = await expectedForContract(full, prev.y, prev.m);
  const wrong = computePayroll({
    ...input,
    params: { ...input.params, overtimeTiers: input.params.overtimeTiers.map((t, i) => (i === 0 ? { ...t, ratePercent: 10 } : t)) },
    counters: { ...input.counters, overtime: input.counters.overtime.map((t) => (t.index === 0 ? { ...t, ratePercent: 10 } : t)) },
  });
  const rows: SampleRow[] = wrong.lines
    .filter((l) => l.amount != null && l.category !== "TAX" && l.category !== "EXPENSE")
    .map((l) => ({ label: rowLabel(l), base: l.base ?? undefined, rate: l.rate ?? undefined, amount: l.amount ?? undefined, employerAmount: l.employerAmount ?? undefined }));
  const pas = wrong.lines.find((l) => l.code === "PAS");
  const meals = wrong.lines.find((l) => l.code === "MEAL_ALLOWANCE");
  const pdf = await samplePayslipPdf({
    title: "BULLETIN DE PAIE",
    employer: `${CONTRACTS[kind].employerName} (document fictif)`,
    period: `Période du 01/${String(prev.m).padStart(2, "0")}/${prev.y} au ${new Date(Date.UTC(prev.y, prev.m, 0)).getUTCDate()}/${String(prev.m).padStart(2, "0")}/${prev.y}`,
    rows,
    totals: [
      { label: "Salaire brut", amount: wrong.gross },
      { label: "Net à payer avant impôt sur le revenu", amount: wrong.netBeforeTax },
      ...(pas?.amount != null ? [{ label: "Impôt sur le revenu prélevé à la source", base: pas.base ?? undefined, rate: pas.rate ?? undefined, amount: pas.amount }] : []),
      ...(meals?.amount != null ? [{ label: "Indemnités de panier", base: meals.base ?? undefined, rate: meals.rate ?? undefined, amount: meals.amount }] : []),
      ...(wrong.netPaid != null ? [{ label: "Net payé", amount: wrong.netPaid }] : []),
    ],
  });
  const buf = Buffer.from(pdf);
  const payslip = await db.payslip.create({
    data: {
      userId,
      contractId: contract.id,
      periodMonth: new Date(`${prev.key}T00:00:00Z`),
      fileKey: await putEncrypted(buf),
      fileName: `bulletin-exemple-${prev.key.slice(0, 7)}.pdf`,
      mimeType: "application/pdf",
      fileSize: buf.length,
    },
  });
  await analyzePayslip(payslip.id, true);
  return contract;
}
