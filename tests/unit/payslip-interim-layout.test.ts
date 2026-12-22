import { describe, expect, it } from "vitest";
import { checkPayslip } from "@/lib/payslip/check";
import { CHANGED_DEFAULT_SYNONYMS, DEFAULT_SYNONYMS } from "@/lib/payslip/codes";
import { parsePayslipText } from "@/lib/payslip/parse";

/** Bulletin fictif au format « Base | Taux salarial | Part salarié | Part employeur » (agence d'intérim). */
const SLIP = `BULLETIN DE PAIE numéro 1234567 - 100 Page 1
Période du 01/11/2026 au 30/11/2026
001 HEURES NORMALES 100,00 12,0000 1 200,00
015 HEURES JOUR FERIE CHOME 7,00 12,0000 84,00
315 Prise de CONGES PAYES 5,00 12,0000 60,00
390 INDEMN. FIN MISSION 1 344,00 10,00 134,40
399 CONGES PAYES 1 478,40 10,00 147,84
490 Mise en CET 390 1 344,00 134,40
490 Mise en CET 399 1 478,40 147,84
495 Paiement CET 100,00 1,0000 100,00
Total Brut 1 444,00
802 ACOMPTE VIREMENT 06/11/2026 50,00
Cotisations et contributions sociales Base Taux salarial Part salarié Part employeur
Sécurité sociale-Maladie Maternité Invalidité Décès 1444,00 101,08
Sécurité sociale-Maladie Maternité Invalidité Décès 1444,00
Accidents du travail - Maladies professionnelles 1444,00 40,43
Sécurité sociale plafonnée 1444,00 6,900 99,64 123,46
Complémentaire Tranche 1 1 444,00 4,000 57,76 62,00
Assurance Chômage 1444,00 58,48
CSG non imposable à l'impôt sur le revenu 1419,00 6,800 96,49
Allègements des cotisations 20,00 11,31 -2,26
Total des cotisations et contributions 251,63 285,49
NET SOCIAL 1 192,37
NET A PAYER AVANT IMPOT SUR LE REVENU 1 142,37`;

describe("bulletin d'intérim : colonnes salarié / employeur, CET, acompte", () => {
  const p = parsePayslipText(SLIP, DEFAULT_SYNONYMS);
  const line = (start: string) => p.lines.find((l) => l.rawLabel.startsWith(start))!;

  it("une cotisation sans taux salarial n'a qu'une part employeur", () => {
    expect(line("Sécurité sociale-Maladie")).toMatchObject({ code: "CONTRIB", base: 1444, amount: null, employerAmount: 101.08 });
    expect(line("Assurance Chômage")).toMatchObject({ amount: null, employerAmount: 58.48 });
    expect(line("Sécurité sociale plafonnée")).toMatchObject({ rate: 6.9, amount: 99.64, employerAmount: 123.46 });
  });

  it("« Tranche 1 1 444,00 » : le 1 appartient au libellé", () => {
    expect(line("Complémentaire Tranche")).toMatchObject({ rawLabel: "Complémentaire Tranche 1", base: 1444, rate: 4, amount: 57.76 });
  });

  it("codes : férié chômé et congés pris payés, mise en CET retirée, paiement CET, acompte, allègement", () => {
    expect(line("015 HEURES JOUR FERIE CHOME").code).toBe("PAID_ABSENCE");
    expect(line("315 Prise de CONGES PAYES").code).toBe("PAID_ABSENCE");
    expect(line("490 Mise en CET").code).toBe("CET_DEPOSIT");
    expect(line("495 Paiement CET").code).toBe("CET_PAYMENT");
    expect(line("802 ACOMPTE").code).toBe("ADVANCE");
    expect(line("Allègements des cotisations").code).toBe("CONTRIB_RELIEF");
  });

  it("totaux justes : brut, puis brut − cotisations − acompte = net avant impôt", () => {
    const r = checkPayslip({ lines: p.lines, totals: p.totals, expected: null, previous: null, toleranceCents: 5 });
    const f = (code: string) => r.findings.find((x) => x.code === code)!;
    expect(f("SUM_GROSS")).toMatchObject({ status: "OK", expected: 1444 });
    expect(f("SUM_NET")).toMatchObject({ status: "OK", expected: 1142.37 });
    expect(r.findings.filter((x) => x.status === "MISMATCH")).toEqual([]);
  });
});

describe("dictionnaire par défaut", () => {
  it("chaque synonyme dont le code a changé existe avec son nouveau code (l'ancien est remplacé en base)", () => {
    for (const c of CHANGED_DEFAULT_SYNONYMS) {
      expect(DEFAULT_SYNONYMS.some((d) => d.pattern === c.pattern && d.code === c.to), c.pattern).toBe(true);
    }
  });
});
