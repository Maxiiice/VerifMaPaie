import "server-only";
import { db } from "@/lib/db";
import { readProfileParams, type ProfileParams } from "@/lib/payroll/profile-schema";
import { computeAlerts } from "@/lib/time/alerts";
import { aggregate, loadRangeForMonth, summarizeDays, type DaySummary, type EntryInput, type PeriodCounters, type TimeRules } from "@/lib/time/compute";
import { readAlertSettings } from "@/lib/time/limits";
import { addDays, fromParisLocal, monthRange } from "@/lib/time/tz";
import type { Contract, PayProfile } from "@/lib/generated/prisma/client";
import { readBreaks } from "@/lib/time/breaks";

export type ContractWithProfile = Contract & { profile: PayProfile | null; params: ProfileParams };

/** Profil applicable à une date (dernière version dont la date d'effet est antérieure ou égale). */
export function profileAt(profiles: PayProfile[], at: Date): PayProfile | null {
  return [...profiles].filter((p) => p.effectiveFrom <= at).sort((a, b) => +b.effectiveFrom - +a.effectiveFrom)[0] ?? null;
}

export function rulesFor(contract: Contract, params: ProfileParams): TimeRules {
  const weekly = Number(contract.weeklyHours);
  const firstThreshold = params.overtimeTiers.length ? Math.min(...params.overtimeTiers.map((t) => t.fromHours)) : null;
  return {
    weeklyContractHours: weekly,
    partTime: contract.type === "TEMPS_PARTIEL" || (firstThreshold != null && weekly < firstThreshold),
    overtimeTiers: params.overtimeTiers,
    complementaryTiers: params.complementaryTiers,
    nightWindow: params.nightWindow,
    holidayRegion: contract.holidayRegion,
  };
}

export async function listContracts(userId: string, at: Date = new Date()): Promise<ContractWithProfile[]> {
  const contracts = await db.contract.findMany({
    where: { userId },
    include: { profiles: true },
    orderBy: [{ status: "asc" }, { startDate: "desc" }],
  });
  return contracts.map(({ profiles, ...c }) => {
    const profile = profileAt(profiles, at);
    return { ...c, profile, params: readProfileParams(profile?.params) };
  });
}

export function toEntryInput(e: { id: string; start: Date; end: Date | null; breakMinutes: number; breaks?: unknown; kind: EntryInput["kind"] }): EntryInput {
  return { id: e.id, start: e.start, end: e.end, breakMinutes: e.breakMinutes, breaks: readBreaks(e.breaks), kind: e.kind };
}

export type ContractMonth = {
  contract: ContractWithProfile;
  counters: PeriodCounters;
  days: Map<string, DaySummary>;
};

/** Toutes les données d'un mois : pointages, compteurs par contrat, alertes, frais. */
export async function getMonthData(userId: string, year: number, month: number) {
  const range = loadRangeForMonth(year, month);
  const { from, to } = monthRange(year, month);
  const monthStart = fromParisLocal(from);
  const contracts = await listContracts(userId, monthStart);
  const [entries, expenses] = await Promise.all([
    db.timeEntry.findMany({
      where: { userId, start: { gte: fromParisLocal(addDays(range.from, -1)), lt: fromParisLocal(addDays(range.to, 1)) } },
      orderBy: { start: "asc" },
      include: { mission: { select: { label: true } } },
    }),
    db.expense.findMany({
      where: { userId, date: { gte: new Date(`${from}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) } },
      orderBy: { date: "asc" },
    }),
  ]);
  const now = new Date();
  const perContract: ContractMonth[] = contracts
    .map((contract) => {
      const own = entries.filter((e) => e.contractId === contract.id).map(toEntryInput);
      const rules = rulesFor(contract, contract.params);
      const days = summarizeDays(own, rules, now);
      return { contract, days, counters: aggregate(days, rules, from, to) };
    })
    .filter((c) => c.counters.workedMinutes > 0 || c.counters.onCallMinutes > 0 || c.contract.status !== "ENDED");

  const alerts = computeAlerts(entries.map(toEntryInput), readAlertSettings((await db.user.findUnique({ where: { id: userId }, select: { alertSettings: true } }))?.alertSettings), now).filter(
    (a) => a.date >= range.from && a.date <= range.to,
  );

  return { year, month, from, to, contracts, perContract, entries, expenses, alerts };
}

export async function getRunningEntry(userId: string) {
  return db.timeEntry.findFirst({
    where: { userId, end: null },
    orderBy: { start: "desc" },
    include: { contract: { select: { label: true } } },
  });
}
