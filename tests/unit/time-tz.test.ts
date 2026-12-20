import { describe, expect, it } from "vitest";
import { addDays, dayKey, fromParisLocal, isoWeekday, weekStartKey } from "@/lib/time/tz";
import { easterSunday, frenchHolidays, holidayName } from "@/lib/time/holidays";

describe("fuseau Europe/Paris", () => {
  it("convertit une heure locale d'hiver (UTC+1)", () => {
    expect(fromParisLocal("2026-01-15", "08:00").toISOString()).toBe("2026-01-15T07:00:00.000Z");
  });
  it("convertit une heure locale d'été (UTC+2)", () => {
    expect(fromParisLocal("2026-07-15", "08:00").toISOString()).toBe("2026-07-15T06:00:00.000Z");
  });
  it("donne le jour parisien d'un instant UTC proche de minuit", () => {
    expect(dayKey(new Date("2026-07-14T22:30:00Z"))).toBe("2026-07-15");
  });
  it("arithmétique de jours et semaines ISO", () => {
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(isoWeekday("2026-12-20")).toBe(7);
    expect(weekStartKey("2026-12-20")).toBe("2026-12-14");
  });
});

describe("jours fériés", () => {
  it("calcule Pâques", () => {
    expect(easterSunday(2025)).toBe("2025-04-20");
    expect(easterSunday(2026)).toBe("2026-04-05");
    expect(easterSunday(2027)).toBe("2027-03-28");
  });
  it("liste les 11 fériés nationaux", () => {
    const h = frenchHolidays(2026);
    expect(h.size).toBe(11);
    expect(h.get("2026-04-06")).toBe("Lundi de Pâques");
    expect(h.get("2026-05-14")).toBe("Ascension");
    expect(h.get("2026-05-25")).toBe("Lundi de Pentecôte");
  });
  it("ajoute les fériés d'Alsace-Moselle", () => {
    const h = frenchHolidays(2026, "ALSACE_MOSELLE");
    expect(h.size).toBe(13);
    expect(h.get("2026-04-03")).toBe("Vendredi saint");
    expect(holidayName("2026-12-26", "ALSACE_MOSELLE")).toBe("Saint-Étienne");
    expect(holidayName("2026-12-26")).toBeUndefined();
  });
});
