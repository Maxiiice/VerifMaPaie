import { describe, expect, it } from "vitest";
import { diffParams } from "@/lib/payroll/diff";
import { profileParamsSchema } from "@/lib/payroll/profile-schema";

describe("changement de taux entre deux versions", () => {
  it("détecte un taux horaire, une majoration HS et une cotisation modifiés", () => {
    const contrib = { id: "x", label: "Retraite", baseKind: "GROSS" as const, basePercent: null, employeeRate: 6.9, employerRate: null, addBackToTaxable: false };
    const a = profileParamsSchema.parse({ hourlyRate: 12, overtimeTiers: [{ fromHours: 35, toHours: null, ratePercent: 25 }], contributions: [contrib] });
    const b = profileParamsSchema.parse({ hourlyRate: 12.3, overtimeTiers: [{ fromHours: 35, toHours: null, ratePercent: 10 }], contributions: [{ ...contrib, employeeRate: 7 }] });
    const d = diffParams(a, b);
    expect(d.map((x) => x.key)).toEqual(["hourlyRate", "overtime:35", "contrib:Retraite"]);
    expect(d[0]).toMatchObject({ before: 12, after: 12.3 });
  });
  it("rien ne change → liste vide ; un champ vidé compte comme un changement", () => {
    const a = profileParamsSchema.parse({ hourlyRate: 12 });
    expect(diffParams(a, a)).toEqual([]);
    expect(diffParams(a, profileParamsSchema.parse({}))).toHaveLength(1);
  });
});
