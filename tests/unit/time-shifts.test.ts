import { describe, expect, it } from "vitest";
import { buildShiftRanges } from "@/lib/time/shifts";

const iso = (r: ReturnType<typeof buildShiftRanges>) => (r.ok ? r.ranges.map((x) => [x.start.toISOString(), x.end.toISOString(), x.breakMinutes]) : r);

describe("buildShiftRanges", () => {
  it("journée coupée simple (heure d'hiver)", () => {
    expect(iso(buildShiftRanges("2026-01-11", [
      { startTime: "07:00", endTime: "11:00", breakMinutes: 0 },
      { startTime: "17:00", endTime: "21:00", breakMinutes: 0 },
    ]))).toEqual([
      ["2026-01-11T06:00:00.000Z", "2026-01-11T10:00:00.000Z", 0],
      ["2026-01-11T16:00:00.000Z", "2026-01-11T20:00:00.000Z", 0],
    ]);
  });

  it("plage qui passe minuit puis reprise le lendemain", () => {
    expect(iso(buildShiftRanges("2026-01-10", [
      { startTime: "20:00", endTime: "23:30", breakMinutes: 0 },
      { startTime: "00:15", endTime: "04:00", breakMinutes: 15 },
    ]))).toEqual([
      ["2026-01-10T19:00:00.000Z", "2026-01-10T22:30:00.000Z", 0],
      ["2026-01-10T23:15:00.000Z", "2026-01-11T03:00:00.000Z", 15],
    ]);
  });

  it("plage de nuit à cheval sur minuit", () => {
    const r = buildShiftRanges("2026-01-10", [{ startTime: "22:00", endTime: "06:00", breakMinutes: 30 }]);
    expect(iso(r)).toEqual([["2026-01-10T21:00:00.000Z", "2026-01-11T05:00:00.000Z", 30]]);
  });

  it("refuse les chevauchements, les pauses trop longues et les plages vides", () => {
    const overlap = buildShiftRanges("2026-01-11", [
      { startTime: "08:00", endTime: "12:00", breakMinutes: 0 },
      { startTime: "11:00", endTime: "13:00", breakMinutes: 0 },
    ]);
    expect(overlap).toEqual({ ok: false, index: 1, message: "Cette plage chevauche la précédente." });
    expect(buildShiftRanges("2026-01-11", [{ startTime: "08:00", endTime: "09:00", breakMinutes: 60 }])).toMatchObject({ ok: false, index: 0 });
    expect(buildShiftRanges("2026-01-11", [{ startTime: "08:00", endTime: "08:00", breakMinutes: 0 }])).toMatchObject({ ok: false });
    expect(buildShiftRanges("2026-01-11", [])).toMatchObject({ ok: false });
  });
});
