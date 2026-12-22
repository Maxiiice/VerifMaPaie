/**
 * Codes canoniques des lignes de bulletin. Les libellés réels varient d'un logiciel de paie à l'autre :
 * le dictionnaire de synonymes (table SynonymEntry, éditable depuis /admin) relie un libellé à un code.
 *
 * Aucun taux ici : uniquement la nature de chaque ligne.
 */

/** DEDUCTION : retiré du brut (mise en CET) ; ADVANCE : déjà versé, retiré du net (acompte). */
export type CodeKind = "REMUNERATION" | "END_OF_CONTRACT" | "DEDUCTION" | "CONTRIBUTION" | "TAX" | "ADVANCE" | "EXPENSE" | "TOTAL" | "IGNORE";

/** `percent` : le taux de la ligne s'exprime en % de la base (sinon en € par unité). */
export const PAYSLIP_CODES = {
  BASE_SALARY: { label: "Salaire de base (mensualisé)", kind: "REMUNERATION", percent: false },
  BASE_HOURS: { label: "Heures normales", kind: "REMUNERATION", percent: false },
  OVERTIME: { label: "Heures supplémentaires", kind: "REMUNERATION", percent: false },
  COMPLEMENTARY: { label: "Heures complémentaires", kind: "REMUNERATION", percent: false },
  NIGHT_PREMIUM: { label: "Majoration de nuit", kind: "REMUNERATION", percent: false },
  SUNDAY_PREMIUM: { label: "Majoration du dimanche", kind: "REMUNERATION", percent: false },
  HOLIDAY_PREMIUM: { label: "Majoration jour férié", kind: "REMUNERATION", percent: false },
  ON_CALL: { label: "Astreinte", kind: "REMUNERATION", percent: false },
  BONUS: { label: "Prime", kind: "REMUNERATION", percent: false },
  PAID_ABSENCE: { label: "Absence payée (congés pris, férié chômé)", kind: "REMUNERATION", percent: false },
  CET_PAYMENT: { label: "Paiement du CET (épargne versée)", kind: "REMUNERATION", percent: false },
  CET_DEPOSIT: { label: "Mise en CET (épargne retirée du brut)", kind: "DEDUCTION", percent: false },
  IFM: { label: "Indemnité de fin de mission", kind: "END_OF_CONTRACT", percent: true },
  PRECARITY: { label: "Indemnité de précarité", kind: "END_OF_CONTRACT", percent: true },
  ICCP: { label: "Indemnité compensatrice de congés payés", kind: "END_OF_CONTRACT", percent: true },
  CONTRIB: { label: "Cotisation", kind: "CONTRIBUTION", percent: true },
  CONTRIB_RELIEF: { label: "Réduction de cotisations salariales (heures sup…)", kind: "CONTRIBUTION", percent: true },
  PAS: { label: "Prélèvement à la source", kind: "TAX", percent: true },
  ADVANCE: { label: "Acompte déjà versé", kind: "ADVANCE", percent: false },
  MEAL_ALLOWANCE: { label: "Indemnité de panier", kind: "EXPENSE", percent: false },
  KM_ALLOWANCE: { label: "Indemnité kilométrique", kind: "EXPENSE", percent: false },
  TOTAL_GROSS: { label: "Total brut", kind: "TOTAL", percent: false },
  TOTAL_CONTRIBUTIONS: { label: "Total des cotisations", kind: "TOTAL", percent: false },
  NET_BEFORE_TAX: { label: "Net à payer avant impôt", kind: "TOTAL", percent: false },
  NET_TAXABLE: { label: "Net imposable", kind: "TOTAL", percent: false },
  NET_PAID: { label: "Net payé", kind: "TOTAL", percent: false },
  HOURS_PAID: { label: "Total des heures payées", kind: "TOTAL", percent: false },
  IGNORE: { label: "Ligne ignorée (cumul, information…)", kind: "IGNORE", percent: false },
} as const satisfies Record<string, { label: string; kind: CodeKind; percent: boolean }>;

export type PayslipCode = keyof typeof PAYSLIP_CODES;
export const PAYSLIP_CODE_KEYS = Object.keys(PAYSLIP_CODES) as PayslipCode[];

export function isPayslipCode(c: unknown): c is PayslipCode {
  return typeof c === "string" && c in PAYSLIP_CODES;
}

export function kindOf(code: string | null | undefined): CodeKind | null {
  return isPayslipCode(code) ? PAYSLIP_CODES[code].kind : null;
}

/** Lignes d'heures dont la base est un nombre d'heures payées. */
export const HOUR_CODES: PayslipCode[] = ["BASE_HOURS", "OVERTIME", "COMPLEMENTARY"];

/**
 * Synonymes fournis par défaut (copiés dans la table SynonymEntry au premier usage, puis éditables).
 * Motif simple = « le libellé normalisé contient ce texte » ; le motif le plus long l'emporte.
 */
/**
 * Version des synonymes par défaut : quand elle augmente, les synonymes manquants sont ajoutés au
 * dictionnaire en base (sans toucher à ceux modifiés depuis l'administration).
 */
export const DEFAULT_SYNONYMS_VERSION = 3;

/**
 * Synonymes par défaut dont le code a changé d'une version à l'autre : remplacés en base
 * seulement s'ils ont encore l'ancien code (une modification faite dans l'administration est gardée).
 */
export const CHANGED_DEFAULT_SYNONYMS: { pattern: string; from: PayslipCode; to: PayslipCode }[] = [
  { pattern: "prise de conges", from: "IGNORE", to: "PAID_ABSENCE" },
  { pattern: "ferie chome", from: "IGNORE", to: "PAID_ABSENCE" },
  { pattern: "mise en cet", from: "IGNORE", to: "CET_DEPOSIT" },
  { pattern: "paiement cet", from: "IGNORE", to: "CET_PAYMENT" },
  { pattern: "acompte", from: "IGNORE", to: "ADVANCE" },
];

export const DEFAULT_SYNONYMS: { pattern: string; code: PayslipCode; isRegex?: boolean }[] = [
  // v2 — bulletins d'intérim (lignes numérotées « 001 HEURES NORMALES », CET, CSG « imposable à l'impôt sur le revenu »)
  { pattern: "imposable a l impot sur le revenu", code: "CONTRIB" },
  { pattern: "dont evolution de la remuneration", code: "IGNORE" },
  { pattern: "autres contributions dues par l employeur", code: "IGNORE" },
  { pattern: "complementaire incapacite", code: "CONTRIB" },
  { pattern: "accidents du travail", code: "CONTRIB" },
  { pattern: "fin mission", code: "IFM" },
  { pattern: "conges payes", code: "ICCP" },
  // v3 — CET, congés pris et acompte comptés dans les totaux
  { pattern: "prise de conges", code: "PAID_ABSENCE" },
  { pattern: "allegements des cotisations", code: "CONTRIB_RELIEF" },
  { pattern: "reduction de cotisations salariales", code: "CONTRIB_RELIEF" },
  { pattern: "mise en cet", code: "CET_DEPOSIT" },
  { pattern: "paiement cet", code: "CET_PAYMENT" },
  { pattern: "acompte", code: "ADVANCE" },
  { pattern: "avance sur salaire", code: "ADVANCE" },
  { pattern: "ferie chome", code: "PAID_ABSENCE" },
  { pattern: "^(per|cum)$", code: "IGNORE", isRegex: true },
  { pattern: "complementaire tranche", code: "CONTRIB" },
  { pattern: "heures formation", code: "BASE_HOURS" },
  // Totaux (motifs longs pour l'emporter sur les lignes de détail)
  { pattern: "salaire brut", code: "TOTAL_GROSS" },
  { pattern: "total brut", code: "TOTAL_GROSS" },
  { pattern: "brut fiscal", code: "IGNORE" },
  { pattern: "total des cotisations", code: "TOTAL_CONTRIBUTIONS" },
  { pattern: "total cotisations", code: "TOTAL_CONTRIBUTIONS" },
  { pattern: "total des retenues", code: "TOTAL_CONTRIBUTIONS" },
  { pattern: "net a payer avant impot", code: "NET_BEFORE_TAX" },
  { pattern: "net avant impot", code: "NET_BEFORE_TAX" },
  { pattern: "net a payer avant prelevement", code: "NET_BEFORE_TAX" },
  { pattern: "net imposable", code: "NET_TAXABLE" },
  { pattern: "net fiscal", code: "NET_TAXABLE" },
  { pattern: "net social", code: "IGNORE" },
  { pattern: "net paye", code: "NET_PAID" },
  { pattern: "net a payer", code: "NET_PAID" },
  { pattern: "net verse", code: "NET_PAID" },
  { pattern: "total heures payees", code: "HOURS_PAID" },
  { pattern: "heures payees", code: "HOURS_PAID" },
  { pattern: "cumul", code: "IGNORE" },
  { pattern: "montant net des heures", code: "IGNORE" },
  { pattern: "allegement", code: "IGNORE" },
  { pattern: "reduction generale", code: "IGNORE" },
  { pattern: "cout global", code: "IGNORE" },
  { pattern: "total verse par l employeur", code: "IGNORE" },
  { pattern: "plafond securite sociale", code: "IGNORE" },
  // PAS
  { pattern: "impot sur le revenu", code: "PAS" },
  { pattern: "prelevement a la source", code: "PAS" },
  { pattern: "pas taux", code: "PAS" },
  // Rémunération
  { pattern: "salaire de base", code: "BASE_SALARY" },
  { pattern: "salaire mensuel", code: "BASE_SALARY" },
  { pattern: "appointements", code: "BASE_SALARY" },
  { pattern: "heures normales", code: "BASE_HOURS" },
  { pattern: "heures travaillees", code: "BASE_HOURS" },
  { pattern: "heures de mission", code: "BASE_HOURS" },
  { pattern: "heures mission", code: "BASE_HOURS" },
  { pattern: "salaire horaire", code: "BASE_HOURS" },
  { pattern: "taux horaire", code: "BASE_HOURS" },
  { pattern: "heures supplementaires", code: "OVERTIME" },
  { pattern: "heures sup", code: "OVERTIME" },
  { pattern: "^h ?s\\b", code: "OVERTIME", isRegex: true },
  { pattern: "heures complementaires", code: "COMPLEMENTARY" },
  { pattern: "heures compl", code: "COMPLEMENTARY" },
  { pattern: "majoration nuit", code: "NIGHT_PREMIUM" },
  { pattern: "majoration de nuit", code: "NIGHT_PREMIUM" },
  { pattern: "heures de nuit", code: "NIGHT_PREMIUM" },
  { pattern: "travail de nuit", code: "NIGHT_PREMIUM" },
  { pattern: "majoration dimanche", code: "SUNDAY_PREMIUM" },
  { pattern: "heures dimanche", code: "SUNDAY_PREMIUM" },
  { pattern: "travail du dimanche", code: "SUNDAY_PREMIUM" },
  { pattern: "majoration ferie", code: "HOLIDAY_PREMIUM" },
  { pattern: "jour ferie", code: "HOLIDAY_PREMIUM" },
  { pattern: "heures ferie", code: "HOLIDAY_PREMIUM" },
  { pattern: "astreinte", code: "ON_CALL" },
  { pattern: "prime", code: "BONUS" },
  { pattern: "gratification", code: "BONUS" },
  { pattern: "13e mois", code: "BONUS" },
  { pattern: "treizieme mois", code: "BONUS" },
  // Fin de contrat
  { pattern: "fin de mission", code: "IFM" },
  { pattern: "ifm", code: "IFM" },
  { pattern: "precarite", code: "PRECARITY" },
  { pattern: "fin de contrat", code: "PRECARITY" },
  { pattern: "compensatrice de conges", code: "ICCP" },
  { pattern: "iccp", code: "ICCP" },
  { pattern: "indemnite conges payes", code: "ICCP" },
  { pattern: "indemnite de conges payes", code: "ICCP" },
  // Frais
  { pattern: "panier", code: "MEAL_ALLOWANCE" },
  { pattern: "indemnite repas", code: "MEAL_ALLOWANCE" },
  { pattern: "titre restaurant", code: "IGNORE" },
  { pattern: "kilometrique", code: "KM_ALLOWANCE" },
  { pattern: "indemnites km", code: "KM_ALLOWANCE" },
  // Cotisations
  { pattern: "securite sociale", code: "CONTRIB" },
  { pattern: "maladie", code: "CONTRIB" },
  { pattern: "vieillesse", code: "CONTRIB" },
  { pattern: "retraite", code: "CONTRIB" },
  { pattern: "complementaire sante", code: "CONTRIB" },
  { pattern: "mutuelle", code: "CONTRIB" },
  { pattern: "prevoyance", code: "CONTRIB" },
  { pattern: "chomage", code: "CONTRIB" },
  { pattern: "assurance chomage", code: "CONTRIB" },
  { pattern: "csg", code: "CONTRIB" },
  { pattern: "crds", code: "CONTRIB" },
  { pattern: "agirc", code: "CONTRIB" },
  { pattern: "arrco", code: "CONTRIB" },
  { pattern: "tranche 1", code: "CONTRIB" },
  { pattern: "tranche 2", code: "CONTRIB" },
  { pattern: "ceg", code: "CONTRIB" },
  { pattern: "cet", code: "CONTRIB" },
  { pattern: "apec", code: "CONTRIB" },
  { pattern: "fafsea", code: "CONTRIB" },
  { pattern: "fastt", code: "CONTRIB" },
  { pattern: "accident du travail", code: "CONTRIB" },
  { pattern: "famille", code: "CONTRIB" },
  { pattern: "cotisation", code: "CONTRIB" },
];
