import "server-only";
import { db } from "@/lib/db";
import { computePayroll, type PayrollInput, type PayrollResult } from "@/lib/payroll/engine";
import { readProfileParams } from "@/lib/payroll/profile-schema";
import { aggregate, loadRangeForMonth, summarizeDays } from "@/lib/time/compute";
import { addDays, fromParisLocal, monthRange } from "@/lib/time/tz";
import { profileAt, rulesFor, toEntryInput } from "./hours";
import type { Contract, PayProfile } from "@/lib/generated/prisma/client";

export type ExpectedPayslip = {
  contract: Contract;
  profile: PayProfile | null;
  result: PayrollResult;
  /** Entrées du calcul (compteurs, frais…), pour recalculer une variante */
  input: PayrollInput;
  year: number;
  month: number;
};

const monthsBetween = (fromY: number, fromM: number, toY: number, toM: number) => {
  const out: [number, number][] = [];
  let y = fromY;
  let m = fromM;
  while (y < toY || (y === toY && m <= toM)) {
    out.push([y, m]);
    m++;
    if (m === 13) {
      m = 1;
      y++;
    }
  }
  return out;
};

/**
 * Paie attendue d'un contrat pour un mois. Pour les indemnités versées en fin de contrat,
 * l'assiette des mois précédents est recalculée depuis les pointages.
 */
export async function expectedForContract(contract: Contract & { profiles: PayProfile[] }, year: number, month: number): Promise<ExpectedPayslip> {
  const { from, to } = monthRange(year, month);
  const profile = profileAt(contract.profiles, fromParisLocal(to));
  const params = readProfileParams(profile?.params);
  const rules = rulesFor(contract, params);

  const startY = contract.startDate.getUTCFullYear();
  const startM = contract.startDate.getUTCMonth() + 1;
  const needHistory = params.endOfContractPayment === "AT_END";
  const range = loadRangeForMonth(needHistory ? startY : year, needHistory ? startM : month);
  const lastRange = loadRangeForMonth(year, month);

  const [entries, expenses] = await Promise.all([
    db.timeEntry.findMany({
      where: { contractId: contract.id, start: { gte: fromParisLocal(addDays(range.from, -1)), lt: fromParisLocal(addDays(lastRange.to, 1)) } },
    }),
    db.expense.findMany({ where: { contractId: contract.id, date: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } } }),
  ]);
  const days = summarizeDays(entries.map(toEntryInput), rules);
  const endsInPeriod = !!contract.endDate && contract.endDate.toISOString().slice(0, 10) >= from && contract.endDate.toISOString().slice(0, 10) <= to;

  let previousEndOfContractBase = 0;
  if (needHistory) {
    for (const [y, m] of monthsBetween(startY, startM, year, month).slice(0, -1)) {
      const r = monthRange(y, m);
      const p = readProfileParams(profileAt(contract.profiles, fromParisLocal(r.to))?.params);
      const res = computePayroll({
        contractType: contract.type,
        params: { ...p, contributions: [] },
        counters: aggregate(days, rulesFor(contract, p), r.from, r.to),
        expenses: { meals: 0, km: 0, otherAmount: 0 },
        endsInPeriod: false,
      });
      previousEndOfContractBase += res.lines.filter((l) => l.endOfContractBase).reduce((s, l) => s + (l.amount ?? 0), 0);
    }
  }

  const input: PayrollInput = {
    contractType: contract.type,
    params,
    counters: aggregate(days, rules, from, to),
    expenses: {
      meals: expenses.filter((e) => e.kind === "MEAL").reduce((s, e) => s + Number(e.quantity), 0),
      km: expenses.filter((e) => e.kind === "KM").reduce((s, e) => s + Number(e.quantity), 0),
      otherAmount: expenses.filter((e) => e.kind === "OTHER").reduce((s, e) => s + Number(e.amount ?? 0), 0),
    },
    endsInPeriod,
    previousEndOfContractBase,
  };
  return { contract, profile, result: computePayroll(input), input, year, month };
}

export async function expectedForMonth(userId: string, year: number, month: number): Promise<ExpectedPayslip[]> {
  const { from, to } = monthRange(year, month);
  const contracts = await db.contract.findMany({
    where: { userId, startDate: { lte: new Date(`${to}T00:00:00Z`) }, OR: [{ endDate: null }, { endDate: { gte: new Date(`${from}T00:00:00Z`) } }] },
    include: { profiles: true },
  });
  return Promise.all(contracts.map((c) => expectedForContract(c, year, month)));
}
