import { frenchHolidays, type HolidayRegion } from "./holidays";
import { addDays, compareKeys, dayKey, fromParisLocal, isoWeekday, monthKey, parisParts, weekStartKey } from "./tz";
import type { ComplementaryTier, OvertimeTier } from "@/lib/payroll/profile-schema";

/**
 * Compteurs d'heures — fonctions pures.
 *
 * Principes :
 * - chaque pointage est découpé par jour calendaire parisien (un poste de nuit compte sur deux jours) ;
 * - la pause est retirée au prorata de la durée de chaque morceau ;
 * - les heures supplémentaires sont les minutes travaillées au-delà du seuil hebdomadaire,
 *   dans l'ordre chronologique : elles tombent donc sur des jours précis, ce qui règle
 *   naturellement les semaines à cheval sur deux mois ;
 * - les majorations nuit / dimanche / férié se cumulent avec les HS (comptées à part) ;
 * - l'astreinte (ON_CALL) n'est pas du temps de travail effectif : compteur séparé.
 */

export type EntryKind = "NORMAL" | "NIGHT" | "SUNDAY" | "HOLIDAY" | "ON_CALL";

export type EntryInput = {
  id: string;
  start: Date;
  end: Date | null;
  /** Total des pauses non payées, pauses avec horaire comprises */
  breakMinutes: number;
  /** Pauses avec leurs heures : retirées exactement à ce moment-là (nuit, dimanche, minuit) */
  breaks?: { start: Date; end: Date }[] | null;
  kind: EntryKind;
};

export type TimeRules = {
  /** Durée contractuelle hebdomadaire (heures) */
  weeklyContractHours: number;
  /** Temps partiel : les heures au-delà du contrat sont des heures complémentaires */
  partTime: boolean;
  overtimeTiers: OvertimeTier[];
  complementaryTiers: ComplementaryTier[];
  nightWindow: { start: string; end: string } | null;
  holidayRegion: HolidayRegion;
};

export type DaySummary = {
  date: string;
  workedMinutes: number;
  nightMinutes: number;
  sundayMinutes: number;
  holidayMinutes: number;
  onCallMinutes: number;
  /** minutes classées par tranche HS (index de tranche) */
  overtimeMinutes: number[];
  complementaryMinutes: number[];
  normalMinutes: number;
  holidayName?: string;
  entryIds: string[];
};

export type PeriodCounters = {
  workedMinutes: number;
  normalMinutes: number;
  overtime: { index: number; label: string; ratePercent: number | null; minutes: number }[];
  complementary: { index: number; label: string; ratePercent: number | null; minutes: number }[];
  nightMinutes: number;
  sundayMinutes: number;
  holidayMinutes: number;
  onCallMinutes: number;
  daysWorked: number;
  /** HS non classables faute de seuils paramétrés */
  overtimeUnconfigured: boolean;
  /** Plage de nuit absente du profil : seules les heures marquées « Nuit » sont comptées */
  nightUnconfigured?: boolean;
};

type Piece = { date: string; start: number; end: number; minutes: number; kind: EntryKind; entryId: string };

const MINUTE = 60_000;

/** Intervalles travaillés : le pointage moins ses pauses avec horaire. */
export function workedIntervals(start: number, end: number, breaks: EntryInput["breaks"]): [number, number][] {
  const cuts = (breaks ?? [])
    .map((b) => [Math.max(start, b.start.getTime()), Math.min(end, b.end.getTime())] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  let cursor = start;
  for (const [a, b] of cuts) {
    if (a > cursor) out.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (end > cursor) out.push([cursor, end]);
  return out;
}

/**
 * Découpe un pointage en morceaux par jour parisien. Les pauses avec horaire sont retirées à leur
 * place exacte ; le reste de la pause (sans horaire) est retiré au prorata.
 */
export function splitEntry(entry: EntryInput, now: Date = new Date()): Piece[] {
  const endDate = entry.end ?? now;
  const start = entry.start.getTime();
  const end = endDate.getTime();
  if (!(end > start)) return [];
  const intervals = workedIntervals(start, end, entry.breaks);
  const raw: { date: string; start: number; end: number }[] = [];
  for (const [iStart, iEnd] of intervals) {
    let cursor = iStart;
    while (cursor < iEnd) {
      const key = dayKey(new Date(cursor));
      const nextMidnight = fromParisLocal(addDays(key, 1)).getTime();
      const segEnd = Math.min(iEnd, nextMidnight);
      raw.push({ date: key, start: cursor, end: segEnd });
      cursor = segEnd;
    }
  }
  const total = raw.reduce((t, r) => t + (r.end - r.start) / MINUTE, 0);
  const timed = (end - start) / MINUTE - total;
  const brk = Math.min(Math.max(entry.breakMinutes - timed, 0), total);
  return raw.map((s) => {
    const dur = (s.end - s.start) / MINUTE;
    return {
      date: s.date,
      start: s.start,
      end: s.end,
      minutes: dur - (total > 0 ? (brk * dur) / total : 0),
      kind: entry.kind,
      entryId: entry.id,
    };
  });
}

/** Minutes d'un intervalle [start,end] qui tombent dans la plage de nuit paramétrée. */
export function nightOverlapMinutes(start: number, end: number, window: { start: string; end: string }): number {
  let total = 0;
  // fenêtres candidates : veille, jour, lendemain (couvre les plages qui passent minuit)
  const startKey = dayKey(new Date(start));
  for (const offset of [-1, 0, 1]) {
    const key = addDays(startKey, offset);
    const ws = fromParisLocal(key, window.start).getTime();
    let we = fromParisLocal(key, window.end).getTime();
    if (we <= ws) we = fromParisLocal(addDays(key, 1), window.end).getTime();
    total += Math.max(0, Math.min(end, we) - Math.max(start, ws));
  }
  return total / MINUTE;
}

function emptyDay(date: string, tiers: number, compTiers: number): DaySummary {
  return {
    date,
    workedMinutes: 0,
    nightMinutes: 0,
    sundayMinutes: 0,
    holidayMinutes: 0,
    onCallMinutes: 0,
    overtimeMinutes: Array(tiers).fill(0),
    complementaryMinutes: Array(compTiers).fill(0),
    normalMinutes: 0,
    entryIds: [],
  };
}

/**
 * Calcule le résumé quotidien de tous les pointages (d'un même contrat).
 * Les pointages doivent couvrir les semaines entières concernées pour que les HS soient justes.
 */
export function summarizeDays(entries: EntryInput[], rules: TimeRules, now: Date = new Date()): Map<string, DaySummary> {
  const tiers = [...rules.overtimeTiers].sort((a, b) => a.fromHours - b.fromHours);
  const compTiers = [...rules.complementaryTiers].sort((a, b) => a.upToPercentOfContract - b.upToPercentOfContract);
  const days = new Map<string, DaySummary>();
  const pieces = entries.flatMap((e) => splitEntry(e, now)).sort((a, b) => a.start - b.start);
  const holidaysByYear = new Map<number, Map<string, string>>();
  const holidayOf = (key: string) => {
    const y = Number(key.slice(0, 4));
    if (!holidaysByYear.has(y)) holidaysByYear.set(y, frenchHolidays(y, rules.holidayRegion));
    return holidaysByYear.get(y)!.get(key);
  };

  // Minutes travaillées cumulées par semaine, dans l'ordre chronologique
  const weekCumul = new Map<string, number>();
  const contractWeekMin = rules.weeklyContractHours * 60;

  for (const p of pieces) {
    const day = days.get(p.date) ?? emptyDay(p.date, tiers.length, compTiers.length);
    days.set(p.date, day);
    if (!day.entryIds.includes(p.entryId)) day.entryIds.push(p.entryId);
    const hName = holidayOf(p.date);
    if (hName) day.holidayName = hName;

    if (p.kind === "ON_CALL") {
      day.onCallMinutes += p.minutes;
      continue;
    }

    day.workedMinutes += p.minutes;
    const ratio = p.minutes / ((p.end - p.start) / MINUTE || 1);
    if (p.kind === "NIGHT") day.nightMinutes += p.minutes;
    else if (rules.nightWindow) day.nightMinutes += nightOverlapMinutes(p.start, p.end, rules.nightWindow) * ratio;
    if (p.kind === "SUNDAY" || isoWeekday(p.date) === 7) day.sundayMinutes += p.minutes;
    if (p.kind === "HOLIDAY" || hName) day.holidayMinutes += p.minutes;

    // Classement normal / complémentaire / supplémentaire
    const week = weekStartKey(p.date);
    let before = weekCumul.get(week) ?? 0;
    let remaining = p.minutes;
    weekCumul.set(week, before + p.minutes);

    const firstOvertimeAt = tiers.length ? tiers[0].fromHours * 60 : Infinity;

    // 1. heures normales (jusqu'au contrat si temps partiel, sinon jusqu'au 1er seuil HS)
    const normalCap = rules.partTime ? Math.min(contractWeekMin, firstOvertimeAt) : firstOvertimeAt;
    const normal = Math.max(0, Math.min(remaining, normalCap - before));
    day.normalMinutes += normal;
    remaining -= normal;
    before += normal;

    // 2. heures complémentaires (temps partiel)
    if (rules.partTime && remaining > 0) {
      let lower = contractWeekMin;
      for (let i = 0; i < compTiers.length && remaining > 0; i++) {
        const upper = Math.min(contractWeekMin * (1 + compTiers[i].upToPercentOfContract / 100), firstOvertimeAt);
        const take = Math.max(0, Math.min(remaining, upper - Math.max(before, lower)));
        day.complementaryMinutes[i] += take;
        remaining -= take;
        before += take;
        lower = upper;
      }
      // au-delà des tranches paramétrées mais sous le seuil HS : restent comptées en normales
      const leftover = Math.max(0, Math.min(remaining, firstOvertimeAt - before));
      day.normalMinutes += leftover;
      remaining -= leftover;
      before += leftover;
    }

    // 3. heures supplémentaires par tranche
    for (let i = 0; i < tiers.length && remaining > 0; i++) {
      const lower = tiers[i].fromHours * 60;
      const upper = tiers[i].toHours == null ? Infinity : tiers[i].toHours! * 60;
      const take = Math.max(0, Math.min(remaining, upper - Math.max(before, lower)));
      day.overtimeMinutes[i] += take;
      remaining -= take;
      before += take;
    }
    // trou éventuel entre tranches mal saisies : compté en normal
    if (remaining > 0) day.normalMinutes += remaining;
  }
  return days;
}

function tierLabel(t: OvertimeTier): string {
  const to = t.toHours == null ? "" : ` à ${t.toHours} h`;
  return `HS de ${t.fromHours} h${to}${t.ratePercent != null ? ` (+${t.ratePercent} %)` : ""}`;
}

function compLabel(t: ComplementaryTier): string {
  return `H. compl. jusqu'à ${t.upToPercentOfContract} %${t.ratePercent != null ? ` (+${t.ratePercent} %)` : ""}`;
}

/** Agrège les jours d'une période [from, to] (clés incluses). */
export function aggregate(days: Map<string, DaySummary>, rules: TimeRules, from: string, to: string): PeriodCounters {
  const tiers = [...rules.overtimeTiers].sort((a, b) => a.fromHours - b.fromHours);
  const compTiers = [...rules.complementaryTiers].sort((a, b) => a.upToPercentOfContract - b.upToPercentOfContract);
  const out: PeriodCounters = {
    workedMinutes: 0,
    normalMinutes: 0,
    overtime: tiers.map((t, i) => ({ index: i, label: tierLabel(t), ratePercent: t.ratePercent, minutes: 0 })),
    complementary: compTiers.map((t, i) => ({ index: i, label: compLabel(t), ratePercent: t.ratePercent, minutes: 0 })),
    nightMinutes: 0,
    sundayMinutes: 0,
    holidayMinutes: 0,
    onCallMinutes: 0,
    daysWorked: 0,
    overtimeUnconfigured: tiers.length === 0,
    nightUnconfigured: !rules.nightWindow,
  };
  for (const d of days.values()) {
    if (compareKeys(d.date, from) < 0 || compareKeys(d.date, to) > 0) continue;
    out.workedMinutes += d.workedMinutes;
    out.normalMinutes += d.normalMinutes;
    out.nightMinutes += d.nightMinutes;
    out.sundayMinutes += d.sundayMinutes;
    out.holidayMinutes += d.holidayMinutes;
    out.onCallMinutes += d.onCallMinutes;
    if (d.workedMinutes > 0) out.daysWorked += 1;
    d.overtimeMinutes.forEach((m, i) => (out.overtime[i].minutes += m));
    d.complementaryMinutes.forEach((m, i) => (out.complementary[i].minutes += m));
  }
  const r = (n: number) => Math.round(n * 100) / 100;
  out.workedMinutes = r(out.workedMinutes);
  out.normalMinutes = r(out.normalMinutes);
  out.nightMinutes = r(out.nightMinutes);
  out.sundayMinutes = r(out.sundayMinutes);
  out.holidayMinutes = r(out.holidayMinutes);
  out.onCallMinutes = r(out.onCallMinutes);
  out.overtime.forEach((t) => (t.minutes = r(t.minutes)));
  out.complementary.forEach((t) => (t.minutes = r(t.minutes)));
  return out;
}

/**
 * Plage de jours à charger pour calculer correctement un mois :
 * du lundi de la semaine du 1er au dimanche de la semaine du dernier jour.
 */
export function loadRangeForMonth(year: number, month: number): { from: string; to: string } {
  const first = `${year}-${String(month).padStart(2, "0")}-01`;
  const last = addDays(month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`, -1);
  return { from: weekStartKey(first), to: addDays(weekStartKey(last), 6) };
}

export function countersForMonth(entries: EntryInput[], rules: TimeRules, year: number, month: number, now?: Date) {
  const days = summarizeDays(entries, rules, now);
  const mk = `${year}-${String(month).padStart(2, "0")}`;
  const from = `${mk}-01`;
  const to = addDays(month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`, -1);
  return { days, counters: aggregate(days, rules, from, to), monthKey: mk };
}

export { monthKey, parisParts };
