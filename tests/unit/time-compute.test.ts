import { describe, expect, it } from "vitest";
import { aggregate, countersForMonth, loadRangeForMonth, nightOverlapMinutes, splitEntry, summarizeDays, type EntryInput, type TimeRules } from "@/lib/time/compute";
import { computeAlerts } from "@/lib/time/alerts";
import { fromParisLocal } from "@/lib/time/tz";
import { readAlertSettings } from "@/lib/time/limits";

const fullTime: TimeRules = {
  weeklyContractHours: 35,
  partTime: false,
  overtimeTiers: [
    { fromHours: 35, toHours: 43, ratePercent: 25 },
    { fromHours: 43, toHours: null, ratePercent: 50 },
  ],
  complementaryTiers: [],
  nightWindow: null,
  holidayRegion: "STANDARD",
};

let n = 0;
function entry(day: string, start: string, end: string, breakMinutes = 0, kind: EntryInput["kind"] = "NORMAL"): EntryInput {
  const s = fromParisLocal(day, start);
  let e = fromParisLocal(day, end);
  if (e <= s) e = new Date(e.getTime() + 24 * 3600_000);
  return { id: `e${n++}`, start: s, end: e, breakMinutes, kind };
}

/** Semaine de 5 jours de `hours` heures (lundi = monday) */
function week(monday: string, hours: number): EntryInput[] {
  const days = [0, 1, 2, 3, 4].map((i) => {
    const d = new Date(`${monday}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const end = `${String(8 + Math.floor(hours)).padStart(2, "0")}:${String(Math.round((hours % 1) * 60)).padStart(2, "0")}`;
  return days.map((d) => entry(d, "08:00", end));
}

describe("découpage des pointages", () => {
  it("coupe un poste de nuit à minuit et répartit la pause au prorata", () => {
    const pieces = splitEntry(entry("2026-03-10", "22:00", "06:00", 60));
    expect(pieces).toHaveLength(2);
    expect(pieces[0].date).toBe("2026-03-10");
    expect(pieces[0].minutes).toBeCloseTo(120 - 15, 5);
    expect(pieces[1].minutes).toBeCloseTo(360 - 45, 5);
  });

  it("calcule le chevauchement avec la plage de nuit (passage de minuit)", () => {
    const e = entry("2026-03-10", "20:00", "02:00");
    expect(nightOverlapMinutes(e.start.getTime(), e.end!.getTime(), { start: "21:00", end: "06:00" })).toBe(300);
  });
});

describe("heures supplémentaires par tranche", () => {
  it("39 h → 4 h en tranche 1", () => {
    const days = summarizeDays(week("2026-03-02", 7.8), fullTime);
    const c = aggregate(days, fullTime, "2026-03-02", "2026-03-08");
    expect(c.workedMinutes).toBe(39 * 60);
    expect(c.normalMinutes).toBe(35 * 60);
    expect(c.overtime[0].minutes).toBe(4 * 60);
    expect(c.overtime[1].minutes).toBe(0);
  });

  it("46 h → 8 h en tranche 1 et 3 h en tranche 2", () => {
    const days = summarizeDays(week("2026-03-02", 9.2), fullTime);
    const c = aggregate(days, fullTime, "2026-03-02", "2026-03-08");
    expect(c.overtime[0].minutes).toBe(8 * 60);
    expect(c.overtime[1].minutes).toBe(3 * 60);
  });

  it("les HS tombent sur les derniers jours de la semaine", () => {
    const days = summarizeDays(week("2026-03-02", 8), fullTime); // 40 h
    expect(days.get("2026-03-02")!.overtimeMinutes[0]).toBe(0);
    expect(days.get("2026-03-06")!.overtimeMinutes[0]).toBe(5 * 60);
  });

  it("sans seuil paramétré, rien n'est classé en HS", () => {
    const rules = { ...fullTime, overtimeTiers: [] };
    const c = aggregate(summarizeDays(week("2026-03-02", 9), rules), rules, "2026-03-02", "2026-03-08");
    expect(c.overtimeUnconfigured).toBe(true);
    expect(c.normalMinutes).toBe(45 * 60);
  });
});

describe("mois à cheval", () => {
  it("une semaine sur deux mois : les HS restent dans le mois du jour où elles sont faites", () => {
    // semaine du lundi 27 avril au vendredi 1er mai 2026 ; 1er mai férié travaillé
    const entries = week("2026-04-27", 9); // 45 h
    const april = countersForMonth(entries, fullTime, 2026, 4);
    const may = countersForMonth(entries, fullTime, 2026, 5);
    expect(april.counters.workedMinutes).toBe(36 * 60);
    expect(april.counters.overtime[0].minutes).toBe(60); // 36e heure le jeudi 30
    expect(may.counters.workedMinutes).toBe(9 * 60);
    expect(may.counters.overtime[0].minutes).toBe(7 * 60);
    expect(may.counters.overtime[1].minutes).toBe(2 * 60);
    expect(may.counters.holidayMinutes).toBe(9 * 60);
  });

  it("charge les semaines entières autour du mois", () => {
    expect(loadRangeForMonth(2026, 5)).toEqual({ from: "2026-04-27", to: "2026-05-31" });
    expect(loadRangeForMonth(2026, 6)).toEqual({ from: "2026-06-01", to: "2026-07-05" });
  });
});

describe("temps partiel et heures complémentaires", () => {
  const partTime: TimeRules = {
    ...fullTime,
    weeklyContractHours: 24,
    partTime: true,
    complementaryTiers: [
      { upToPercentOfContract: 10, ratePercent: 10 },
      { upToPercentOfContract: 33.33, ratePercent: 25 },
    ],
  };
  it("24 h + 5 h → 2,4 h en tranche 1 et 2,6 h en tranche 2", () => {
    const c = aggregate(summarizeDays(week("2026-03-02", 5.8), partTime), partTime, "2026-03-02", "2026-03-08");
    expect(c.normalMinutes).toBe(24 * 60);
    expect(c.complementary[0].minutes).toBeCloseTo(144, 5);
    expect(c.complementary[1].minutes).toBeCloseTo(156, 5);
    expect(c.overtime[0].minutes).toBe(0);
  });
});

describe("nuit, dimanche, férié, astreinte", () => {
  it("compte la nuit selon la plage paramétrée et le dimanche automatiquement", () => {
    const rules = { ...fullTime, nightWindow: { start: "21:00", end: "06:00" } };
    const days = summarizeDays([entry("2026-03-08", "20:00", "23:00")], rules); // dimanche
    const d = days.get("2026-03-08")!;
    expect(d.nightMinutes).toBe(120);
    expect(d.sundayMinutes).toBe(180);
  });

  it("l'astreinte n'est pas du travail effectif", () => {
    const days = summarizeDays([entry("2026-03-10", "18:00", "22:00", 0, "ON_CALL")], fullTime);
    expect(days.get("2026-03-10")!.workedMinutes).toBe(0);
    expect(days.get("2026-03-10")!.onCallMinutes).toBe(240);
  });

  it("type NIGHT explicite = toutes les heures de nuit", () => {
    const days = summarizeDays([entry("2026-03-10", "10:00", "12:00", 0, "NIGHT")], fullTime);
    expect(days.get("2026-03-10")!.nightMinutes).toBe(120);
  });
});

describe("alertes", () => {
  const settings = readAlertSettings(null);
  it("> 10 h par jour", () => {
    const a = computeAlerts([entry("2026-03-10", "06:00", "17:30", 30)], settings);
    expect(a.map((x) => x.kind)).toEqual(["DAILY_MAX"]);
  });
  it("> 48 h par semaine", () => {
    const a = computeAlerts(week("2026-03-02", 9.8), settings);
    expect(a.some((x) => x.kind === "WEEKLY_MAX")).toBe(true);
  });
  it("< 11 h de repos entre deux journées", () => {
    const a = computeAlerts([entry("2026-03-10", "14:00", "23:00"), entry("2026-03-11", "06:00", "12:00")], settings);
    expect(a.find((x) => x.kind === "DAILY_REST")?.minutes).toBe(7 * 60);
  });
  it("pas d'alerte de repos pour une pause déjeuner", () => {
    const a = computeAlerts([entry("2026-03-10", "08:00", "12:00"), entry("2026-03-10", "13:00", "17:00")], settings);
    expect(a).toHaveLength(0);
  });
  it("poste de nuit saisi en deux pointages qui se touchent à minuit : pas d'alerte de repos", () => {
    const a = computeAlerts([entry("2026-03-10", "19:00", "00:00"), entry("2026-03-11", "00:00", "03:00")], settings);
    expect(a.filter((x) => x.kind === "DAILY_REST")).toHaveLength(0);
  });
});

describe("plage de nuit non paramétrée", () => {
  it("signalée dans les compteurs", () => {
    const base = { weeklyContractHours: 35, partTime: false, overtimeTiers: [], complementaryTiers: [], holidayRegion: "STANDARD" as const };
    const e = [entry("2026-03-10", "19:00", "03:00", 30)];
    const none = countersForMonth(e, { ...base, nightWindow: null }, 2026, 3);
    expect(none.counters.nightUnconfigured).toBe(true);
    expect(none.counters.nightMinutes).toBe(0);
    expect(none.counters.workedMinutes).toBe(450);
    const set = countersForMonth(e, { ...base, nightWindow: { start: "21:00", end: "06:00" } }, 2026, 3);
    expect(set.counters.nightUnconfigured).toBe(false);
    expect(set.counters.nightMinutes).toBeGreaterThan(300);
  });
});
