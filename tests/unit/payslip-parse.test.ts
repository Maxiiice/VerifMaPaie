import { describe, expect, it } from "vitest";
import { PDFParse } from "pdf-parse";
import { DEFAULT_SYNONYMS } from "@/lib/payslip/codes";
import { assignColumns, compileSynonyms, detectPeriod, normalizeLabel, parseFrenchNumber, parsePayslipText, percentInLabel, splitLine } from "@/lib/payslip/parse";
import { samplePayslipPdf } from "@/lib/payslip/sample-pdf";

const match = compileSynonyms(DEFAULT_SYNONYMS);

describe("nombres au format français", () => {
  it.each([
    ["1 801,84", 1801.84],
    ["1\u202f801,84", 1801.84],
    ["1.801,84", 1801.84],
    ["1801.84", 1801.84],
    ["12,50-", -12.5],
    ["-12,50", -12.5],
    ["6,9000", 6.9],
    ["25 %", 25],
    ["1.234.567", 1234567],
    ["151,67 €", 151.67],
  ])("%s → %d", (raw, expected) => {
    expect(parseFrenchNumber(raw)).toBe(expected);
  });

  it("refuse le texte et les formats incohérents", () => {
    expect(parseFrenchNumber("abc")).toBeNull();
    expect(parseFrenchNumber("1,2,3")).toBeNull();
    expect(parseFrenchNumber("")).toBeNull();
  });
});

describe("libellés", () => {
  it("normalise accents, casse et ponctuation", () => {
    expect(normalizeLabel("  Sécurité Sociale - Plafonnée ")).toBe("securite sociale plafonnee");
  });

  it("reconnaît les libellés usuels via le dictionnaire", () => {
    expect(match("Heures normales")).toBe("BASE_HOURS");
    expect(match("Heures supplémentaires à 25 %")).toBe("OVERTIME");
    expect(match("Indemnité de fin de mission")).toBe("IFM");
    expect(match("Indemnité compensatrice de congés payés")).toBe("ICCP");
    expect(match("Ind. congés payés sur fin de mission")).toBe("IFM");
    expect(match("Indemnité congés payés fin de mission")).toBe("ICCP");
    expect(match("CSG/CRDS non déductible")).toBe("CONTRIB");
    expect(match("Net à payer avant impôt sur le revenu")).toBe("NET_BEFORE_TAX");
    expect(match("Net à payer")).toBe("NET_PAID");
    expect(match("Impôt sur le revenu prélevé à la source")).toBe("PAS");
    expect(match("Salaire brut")).toBe("TOTAL_GROSS");
    expect(match("Plafond sécurité sociale")).toBe("IGNORE");
    expect(match("Ligne totalement inconnue")).toBeNull();
  });

  it("le motif le plus spécifique l'emporte et les regex invalides sont ignorées", () => {
    const m = compileSynonyms([
      { pattern: "prime", code: "BONUS" },
      { pattern: "prime de panier", code: "MEAL_ALLOWANCE" },
      { pattern: "([", code: "IGNORE", isRegex: true },
    ]);
    expect(m("Prime de panier")).toBe("MEAL_ALLOWANCE");
    expect(m("Prime d'ancienneté")).toBe("BONUS");
    expect(m("Supprimé")).toBeNull();
  });

  it("lit un pourcentage dans un libellé", () => {
    expect(percentInLabel("HS 25 %")).toBe(25);
    expect(percentInLabel("Majoration nuit 12,5%")).toBe(12.5);
    expect(percentInLabel("Heures normales")).toBeNull();
  });
});

describe("découpage des lignes", () => {
  it("sépare libellé et colonnes (espaces, milliers)", () => {
    const { label, nums } = splitLine("Heures normales 151,67 12,5000 1 895,88");
    expect(label).toBe("Heures normales");
    expect(nums.map((n) => n.value)).toEqual([151.67, 12.5, 1895.88]);
  });

  it("utilise les tabulations quand pdf-parse les fournit", () => {
    const { label, nums } = splitLine("Retraite complémentaire T1\t2 222,97\t4,0100\t89,14\t6,0100\t133,60");
    expect(label).toBe("Retraite complémentaire T1");
    expect(nums.map((n) => n.value)).toEqual([2222.97, 4.01, 89.14, 6.01, 133.6]);
  });

  it("rend au libellé les entiers qui précèdent la base (« Tranche 1 »)", () => {
    const { label, nums } = splitLine("Retraite complémentaire Tranche 1 2 222,97 4,01 89,14");
    const cols = assignColumns(nums);
    expect(`${label} ${cols.labelSuffix}`.trim()).toBe("Retraite complémentaire Tranche 1");
    expect(cols).toMatchObject({ base: 2222.97, rate: 4.01, amount: 89.14 });
  });

  it("affecte base / taux / montant en vérifiant base × taux", () => {
    const { nums } = splitLine("Sécurité sociale plafonnée 2 222,97 6,90 153,38 8,55 190,06");
    expect(assignColumns(nums)).toMatchObject({ base: 2222.97, rate: 6.9, amount: 153.38, employerRate: 8.55, employerAmount: 190.06 });
  });

  it("une seule valeur = montant", () => {
    const { nums } = splitLine("Salaire brut 2 222,97");
    expect(assignColumns(nums)).toMatchObject({ base: null, rate: null, amount: 2222.97 });
  });
});

describe("période", () => {
  it("lit la période du bulletin", () => {
    expect(detectPeriod("Période du 01/03/2026 au 31/03/2026")).toBe("2026-03");
    expect(detectPeriod("BULLETIN DE SALAIRE — Février 2026")).toBe("2026-02");
    expect(detectPeriod("Paie 11/2025")).toBe("2025-11");
    expect(detectPeriod("rien ici")).toBeNull();
  });
});

describe("analyse complète", () => {
  const text = [
    "SOCIÉTÉ FICTIVE — 12 rue de l'Exemple 75001 Paris",
    "Période du 01/03/2026 au 31/03/2026",
    "Heures normales 151,67 12,5000 1 895,88",
    "Heures supplémentaires 25 % 8,00 15,6250 125,00",
    "Ligne mystère 3,00 10,00 30,00",
    "Salaire brut 2 050,88",
    "Sécurité sociale plafonnée 2 050,88 6,90 141,51",
    "Net à payer avant impôt sur le revenu 1 909,37",
    "Impôt sur le revenu prélevé à la source 1 909,37 4,50 85,92",
    "Net payé 1 823,45",
  ].join("\n");
  const parsed = parsePayslipText(text, DEFAULT_SYNONYMS);

  it("ignore l'en-tête (adresse) et lit les lignes de paie", () => {
    expect(parsed.lines.map((l) => l.code)).toEqual(["BASE_HOURS", "OVERTIME", null, "TOTAL_GROSS", "CONTRIB", "NET_BEFORE_TAX", "PAS", "NET_PAID"]);
    expect(parsed.period).toBe("2026-03");
  });

  it("extrait les totaux", () => {
    expect(parsed.totals).toMatchObject({ gross: 2050.88, netBeforeTax: 1909.37, withholding: 85.92, netPaid: 1823.45 });
  });

  it("met les libellés inconnus en file, sans chiffres", () => {
    expect(parsed.unrecognized).toEqual(["ligne mystere"]);
  });
});

describe("aller-retour PDF → texte → lignes", () => {
  it("relit un bulletin PDF généré", async () => {
    const pdf = await samplePayslipPdf({
      title: "BULLETIN DE PAIE",
      employer: "Agence Fictive",
      period: "Période du 01/04/2026 au 30/04/2026",
      rows: [
        { label: "Heures normales", base: 151.67, rate: 12.5, amount: 1895.88 },
        { label: "Indemnité de fin de mission", base: 1895.88, rate: 10, amount: 189.59 },
        { label: "Sécurité sociale plafonnée", base: 2085.47, rate: 6.9, amount: 143.9, employerRate: 8.55, employerAmount: 178.31 },
      ],
      totals: [
        { label: "Salaire brut", amount: 2085.47 },
        { label: "Net payé", amount: 1941.57 },
      ],
    });
    const parser = new PDFParse({ data: pdf });
    const { text: t } = await parser.getText({ pageJoiner: "" });
    await parser.destroy();
    const r = parsePayslipText(t, DEFAULT_SYNONYMS);
    expect(r.period).toBe("2026-04");
    expect(r.lines.find((l) => l.code === "CONTRIB")).toMatchObject({ base: 2085.47, rate: 6.9, amount: 143.9, employerRate: 8.55, employerAmount: 178.31 });
    expect(r.totals.gross).toBe(2085.47);
  });
});
