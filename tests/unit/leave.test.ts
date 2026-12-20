import { describe, expect, it } from "vitest";
import { completedMonths, leaveBalances } from "@/lib/time/leave";

describe("congés", () => {
  it("compte les mois civils terminés", () => {
    expect(completedMonths("2026-01-15", null, "2026-04-10")).toEqual(["2026-01", "2026-02", "2026-03"]);
    expect(completedMonths("2026-01-01", "2026-02-20", "2026-06-01")).toEqual(["2026-01", "2026-02"]);
    expect(completedMonths("2026-05-01", null, "2026-05-20")).toEqual([]);
  });

  it("solde = acquis + ajustements − pris, seulement avec un taux saisi", () => {
    const b = leaveBalances(
      [
        { key: "2026-01", cpPerMonth: 2.08, rttPerMonth: null },
        { key: "2026-02", cpPerMonth: 2.08, rttPerMonth: null },
      ],
      [
        { kind: "CP", days: -1 },
        { kind: "CP", days: 3 },
        { kind: "RTT", days: -0.5 },
      ],
    );
    expect(b.CP).toEqual({ acquired: 4.16, adjustments: 3, taken: 1, balance: 6.16, configured: true });
    expect(b.RTT).toMatchObject({ configured: false, balance: -0.5 });
  });
});

import { timesheetCsv } from "@/lib/time/timesheet";

describe("export CSV du relevé d'heures", () => {
  it("format français, échappement et protection contre les formules", () => {
    const csv = timesheetCsv(
      [{ date: "2026-03-10", contract: "Intérim; quai", mission: null, start: "08:00", end: "17:00", breakMinutes: 60, workedMinutes: 480, kind: "NORMAL", note: "=SOMME(A1)" }],
      [],
    );
    expect(csv.startsWith("\ufeffDate;Contrat")).toBe(true);
    expect(csv).toContain('2026-03-10;"Intérim; quai";;08:00;17:00;60;8,00;Normal;\'=SOMME(A1)');
  });
});
