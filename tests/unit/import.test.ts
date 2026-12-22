import { describe, expect, it } from "vitest";
import { classifyDocument, employerKey, parseContractText, payslipFacts, splitPayslipPages } from "@/lib/import/documents";
import { emptyProfileParams } from "@/lib/payroll/profile-schema";
import { DEFAULT_SYNONYMS } from "@/lib/payslip/codes";
import { parsePayslipText } from "@/lib/payslip/parse";
import { linesToProfile } from "@/lib/payslip/to-profile";
import { buildProposal, type ImportPayslip } from "@/lib/import/proposal";
import type { CheckLine } from "@/lib/payslip/check";

const MISSION = `CONTRAT DE MISSION — TRAVAIL TEMPORAIRE
Entreprise de travail temporaire : Agence Rapide Intérim SAS, SIRET 123 456 789 00012
Entreprise utilisatrice : Logistique du Nord
Motif du recours : accroissement temporaire d'activité
Date de début de mission : 02/03/2026
Date de fin de mission : 27/03/2026
Durée hebdomadaire : 35 heures
Taux horaire brut : 12,50 €
Le salarié s'engage à respecter le règlement intérieur. Article 4 : période d'essai de 2 jours.`;

const CDI = `CONTRAT DE TRAVAIL À DURÉE INDÉTERMINÉE
Entre la société Atelier Martin SARL, dont le siège est à Lille,
et Mme Exemple, ci-après « le salarié ».
Article 1 — Le contrat prendra effet le 01/09/2025.
Article 5 — Durée du travail : 39 h par semaine.
Article 6 — Rémunération brute mensuelle : 2 150,00 € pour 169 heures.
Fait en deux exemplaires.`;

const SLIP = `BULLETIN DE PAIE
Agence Rapide Intérim SAS (document fictif)
Période du 01/03/2026 au 31/03/2026
Entreprise utilisatrice : Logistique du Nord
Heures normales 140,00 12,5000 1 750,00
Salaire brut 1 750,00
Net à payer 1 365,00`;

describe("classement des documents", () => {
  it("distingue bulletins, contrats et autres", () => {
    expect(classifyDocument(SLIP)).toBe("PAYSLIP");
    expect(classifyDocument(MISSION)).toBe("CONTRACT");
    expect(classifyDocument(CDI)).toBe("CONTRACT");
    expect(classifyDocument("Facture n° 42 — total TTC 120,00 €")).toBe("UNKNOWN");
  });
});

describe("lecture d'un contrat", () => {
  it("contrat de mission", () => {
    expect(parseContractText(MISSION)).toEqual({
      type: "INTERIM",
      employerName: "Agence Rapide Intérim SAS",
      clientCompany: "Logistique du Nord",
      siren: "123456789",
      startDate: "2026-03-02",
      endDate: "2026-03-27",
      weeklyHours: 35,
      hourlyRate: 12.5,
      monthlySalary: null,
    });
  });

  it("CDI avec salaire mensuel", () => {
    const g = parseContractText(CDI);
    expect(g).toMatchObject({ type: "CDI", employerName: "Atelier Martin SARL", startDate: "2025-09-01", endDate: null, weeklyHours: 39, monthlySalary: 2150 });
  });
});

describe("faits d'un bulletin", () => {
  it("employeur et entreprise utilisatrice", () => {
    expect(payslipFacts(SLIP)).toEqual({ employerName: "Agence Rapide Intérim SAS", clientCompany: "Logistique du Nord", siren: null });
    expect(employerKey("Agence Rapide Intérim SAS", null)).toBe(employerKey("AGENCE RAPIDE INTERIM", null));
  });
});

const line = (position: number, rawLabel: string, code: string, base: number | null, rate: number | null, amount: number | null): CheckLine => ({
  position,
  rawLabel,
  code,
  base,
  rate,
  amount,
  employerRate: null,
  employerAmount: null,
});

function slip(id: string, period: string, rate: number, opts: { employer?: string | null; ifm?: boolean; uploadedAt?: string } = {}): ImportPayslip {
  const lines = [line(0, "Heures normales", "BASE_HOURS", 151.67, rate, Math.round(151.67 * rate * 100) / 100)];
  if (opts.ifm) lines.push(line(1, "Indemnité de fin de mission", "IFM", 1900, 10, 190));
  return {
    payslipId: id,
    fileName: `${id}.pdf`,
    period,
    uploadedAt: opts.uploadedAt ?? `2026-12-01T10:00:0${id.length % 10}Z`,
    facts: { employerName: opts.employer === undefined ? "Agence Rapide Intérim SAS" : opts.employer, clientCompany: null, siren: null },
    lines,
    totals: { gross: null, netBeforeTax: null, netTaxable: null, withholding: null, netPaid: null, hoursPaid: 151.67 },
  };
}

describe("proposition d'import", () => {
  it("regroupe par employeur, déduit le type et crée une version à chaque changement de taux", () => {
    const p = buildProposal({
      contracts: [],
      payslips: [slip("a", "2026-01", 12, { ifm: true }), slip("b", "2026-02", 12, { ifm: true }), slip("c", "2026-03", 12.5, { ifm: true, employer: null })],
    });
    expect(p.contracts).toHaveLength(1);
    const c = p.contracts[0];
    expect(c).toMatchObject({ type: "INTERIM", employerName: "Agence Rapide Intérim SAS", startDate: "2026-01-01", weeklyHours: 35, weeklyHoursGuessed: true });
    expect(c.payslipIds).toEqual(["a", "b", "c"]);
    expect(c.versions.map((v) => [v.effectiveFrom, v.params.hourlyRate, v.params.ifmPercent])).toEqual([
      ["2026-01-01", 12, 10],
      ["2026-03-01", 12.5, 10],
    ]);
    expect(c.versions[1].changes).toEqual(["Taux horaire"]);
  });

  it("utilise le contrat déposé et sépare deux employeurs", () => {
    const p = buildProposal({
      contracts: [{ docId: "d1", fileName: "cdi.pdf", guess: parseContractText(CDI) }],
      payslips: [slip("a", "2026-03", 12.5, { ifm: true }), slip("x", "2025-10", 12.72, { employer: "Atelier Martin" })],
    });
    expect(p.contracts.map((c) => [c.type, c.employerName, c.startDate])).toEqual([
      ["CDI", "Atelier Martin SARL", "2025-09-01"],
      ["INTERIM", "Agence Rapide Intérim SAS", "2026-03-01"],
    ]);
    expect(p.contracts[0]).toMatchObject({ weeklyHours: 39, weeklyHoursGuessed: false, payslipIds: ["x"] });
    // Bulletin du mois de début : la date lue dans le contrat est gardée.
    const same = buildProposal({ contracts: [{ docId: "d2", fileName: "m.pdf", guess: parseContractText(MISSION) }], payslips: [slip("m", "2026-03", 12.5, { ifm: true })] });
    expect(same.contracts[0].startDate).toBe("2026-03-02");
  });

  it("écarte les doublons d'un même mois (garde le dernier déposé)", () => {
    const p = buildProposal({
      contracts: [],
      payslips: [slip("old", "2026-02", 12, { uploadedAt: "2026-12-01T10:00:00Z" }), slip("new", "2026-02", 12, { uploadedAt: "2026-12-01T11:00:00Z" })],
    });
    expect(p.contracts[0].payslipIds).toEqual(["new"]);
    expect(p.duplicates.map((d) => d.payslipId)).toEqual(["old"]);
  });
});

describe("bulletins d'agence d'intérim (format à missions multiples)", () => {
  const page = (num: string, n: number, body: string) => `Eléments du revenu Base Taux Gains Retenues
BRUT Cotisations Val. hrs. sup. IMPOSABLE Non soumis A déduire GAINS RETENUES Total Employeur
EXEMPLE INTERIM EMPLOIS
12 RUE DES TESTS
40000 VILLE
Siret : 12345678900012 APE 7820Z
BULLETIN DE PAIE numéro ${num} Page ${n}
${body}`;

  it("découpe un PDF multi-bulletins par numéro de bulletin", () => {
    const pages = [page("2640681 - 102502", 1, "a"), page("2640681 - 102502", 2, "b"), page("2630511 - 102423", 1, "c"), page("2600928 - 101993", 1, "d")];
    expect(splitPayslipPages(pages)).toEqual([[0, 1], [2], [3]]);
    expect(splitPayslipPages(["un seul bulletin", "suite"])).toEqual([[0, 1]]);
  });

  it("lit l'employeur au-dessus de l'adresse, pas l'en-tête du tableau", () => {
    expect(payslipFacts(page("1 - 2", 1, ""))).toMatchObject({ employerName: "EXEMPLE INTERIM EMPLOIS", siren: "123456789" });
  });

  it("reconnaît IFM, congés payés et CSG, et prend le mois de paie le plus récent", () => {
    const text = page(
      "1 - 2",
      1,
      `Rappel période antérieure
Période du 22/12/2025 au 28/12/2025 Contrat X/1
002 HEURES SUP TAUX 1 1,60 15,01 24,02 Pour info -> 125,000 24,02
Période du 01/01/2026 au 04/01/2026 Contrat X/2
001 HEURES NORMALES 6,50 12,13 78,85
390 INDEMN. FIN MISSION 586,72 10,00 58,67
399 CONGES PAYES 645,39 10,00 64,54
490 Mise en CET 390 586,72 58,67
315 Prise de CONGES PAYES 5,00 12,13 60,65
495 Paiement CET 412,74 1,00 412,74
Total Brut 2170,60
CSG non imposable à l'impôt sur le revenu 1976,42 6,800 134,39
CSG/CRDS imposable à l'impôt sur le revenu 1976,42 2,900 57,32
Impôt sur le revenu prélevé à la source 0,00 0,00 0,00`,
    );
    const p = parsePayslipText(text, DEFAULT_SYNONYMS);
    const code = (label: string) => p.lines.find((l) => l.rawLabel.includes(label))?.code;
    expect(p.period).toBe("2026-01");
    expect(code("INDEMN. FIN MISSION")).toBe("IFM");
    expect(code("399 CONGES PAYES")).toBe("ICCP");
    expect(code("Prise de CONGES")).toBe("IGNORE");
    expect(code("Mise en CET")).toBe("IGNORE");
    expect(code("Paiement CET")).toBe("IGNORE");
    expect(code("CSG non imposable")).toBe("CONTRIB");
    expect(code("CSG/CRDS imposable")).toBe("CONTRIB");
    expect(code("prélevé à la source")).toBe("PAS");
    const hs = p.lines.find((l) => l.code === "OVERTIME")!;
    expect([hs.base, hs.rate, hs.amount]).toEqual([1.6, 15.01, 24.02]);

    // Deux CSG distinctes dans le profil, chacune avec son taux
    const profile = linesToProfile(p.lines, p.totals, emptyProfileParams());
    expect(profile.contributions.map((c) => c.employeeRate)).toEqual([6.8, 2.9]);
  });
});
