import { describe, expect, it } from "vitest";
import { breakMinutesOf, readBreaks, resolvePauses } from "@/lib/time/breaks";
import { countersForMonth, splitEntry } from "@/lib/time/compute";
import { fromParisLocal } from "@/lib/time/tz";

const base = { weeklyContractHours: 35, partTime: false, overtimeTiers: [], complementaryTiers: [], holidayRegion: "STANDARD" as const };

describe("pauses non payées avec horaire", () => {
  // Dimanche 13 décembre 2026, 19:00 → lundi 03:00, pause de 23:45 à 00:15
  const start = fromParisLocal("2026-12-13", "19:00");
  const end = fromParisLocal("2026-12-14", "03:00");

  it("placées dans le poste, le lendemain après minuit", () => {
    const r = resolvePauses(start, end, "2026-12-13", [{ startTime: "23:45", endTime: "00:15" }]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.breaks[0].start).toEqual(fromParisLocal("2026-12-13", "23:45"));
    expect(r.breaks[0].end).toEqual(fromParisLocal("2026-12-14", "00:15"));
    expect(breakMinutesOf(r.breaks)).toBe(30);
  });

  it("refusées hors du poste ou qui se chevauchent", () => {
    expect(resolvePauses(start, end, "2026-12-13", [{ startTime: "18:00", endTime: "18:30" }]).ok).toBe(false);
    expect(resolvePauses(start, end, "2026-12-13", [{ startTime: "02:45", endTime: "03:30" }]).ok).toBe(false);
    expect(resolvePauses(start, end, "2026-12-13", [{ startTime: "22:00", endTime: "22:30" }, { startTime: "22:15", endTime: "22:45" }]).ok).toBe(false);
  });

  it("retirées à l'heure exacte : 15 min au dimanche, 15 min au lundi, nuit exacte", () => {
    const breaks = [{ start: fromParisLocal("2026-12-13", "23:45"), end: fromParisLocal("2026-12-14", "00:15") }];
    const pieces = splitEntry({ id: "e", start, end, breakMinutes: 30, breaks, kind: "NORMAL" });
    const byDay = (d: string) => pieces.filter((p) => p.date === d).reduce((t, p) => t + p.minutes, 0);
    expect(byDay("2026-12-13")).toBe(4 * 60 + 45);
    expect(byDay("2026-12-14")).toBe(2 * 60 + 45);
    const { counters } = countersForMonth([{ id: "e", start, end, breakMinutes: 30, breaks, kind: "NORMAL" }], { ...base, nightWindow: { start: "21:00", end: "06:00" } }, 2026, 12);
    expect(counters.workedMinutes).toBe(450);
    expect(counters.sundayMinutes).toBe(285);
    expect(counters.nightMinutes).toBe(330); // 21:00 → 03:00 moins 30 min
  });

  it("sans horaire : retirée au prorata, comme avant", () => {
    const pieces = splitEntry({ id: "e", start, end, breakMinutes: 30, kind: "NORMAL" });
    expect(pieces.reduce((t, p) => t + p.minutes, 0)).toBe(450);
    expect(pieces[0].minutes).toBeCloseTo(300 - 30 * (300 / 480));
  });

  it("lecture de la colonne JSON", () => {
    expect(readBreaks(null)).toBeNull();
    expect(readBreaks([{ start: "x", end: "y" }])).toBeNull();
    expect(readBreaks([{ start: "2026-12-13T22:45:00.000Z", end: "2026-12-13T23:15:00.000Z" }])).toHaveLength(1);
  });
});
