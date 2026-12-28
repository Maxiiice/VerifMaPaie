import { z } from "zod";

/**
 * Paramètres d'un profil de paie.
 *
 * RÈGLE CLÉ : aucun taux légal n'est codé en dur dans l'application.
 * Chaque valeur est saisie par l'utilisateur à partir de son bulletin (ou préremplie
 * depuis le dernier bulletin analysé, puis validée). `null` = « non paramétré » :
 * la ligne correspondante n'est ni calculée ni contrôlée.
 */

const money = z.number().finite().min(0).max(1_000_000);
const percent = z.number().finite().min(0).max(1000);
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Format HH:MM");
const nullableMoney = money.nullable().default(null);
const nullablePercent = percent.nullable().default(null);

export const overtimeTierSchema = z.object({
  /** Seuil hebdomadaire (en heures) à partir duquel la tranche s'applique */
  fromHours: z.number().min(0).max(168),
  /** Fin de tranche (heures hebdo), null = sans limite */
  toHours: z.number().min(0).max(168).nullable(),
  /** Majoration en % (ex. saisir la valeur lue sur le bulletin) */
  ratePercent: percent.nullable(),
});

export const complementaryTierSchema = z.object({
  /** Limite de la tranche, en % de la durée contractuelle hebdomadaire */
  upToPercentOfContract: z.number().min(0).max(100),
  ratePercent: percent.nullable(),
});

export const contributionSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(120),
  /**
   * GROSS : assiette = brut soumis
   * CAPPED : brut soumis plafonné (plafond saisi dans le profil)
   * ABOVE_CEILING : part du brut au-delà du plafond
   * GROSS_PERCENT : pourcentage du brut (ex. assiette CSG/CRDS — pourcentage saisi)
   * OVERTIME : rémunération des heures supplémentaires et complémentaires du mois (ex. « CSG/CRDS sur H.Supp. »)
   */
  baseKind: z.enum(["GROSS", "CAPPED", "ABOVE_CEILING", "GROSS_PERCENT", "OVERTIME"]),
  basePercent: percent.nullable().default(null),
  employeeRate: percent.nullable().default(null),
  employerRate: percent.nullable().default(null),
  /** Cotisation non déductible : réintégrée dans le net imposable (ex. CSG non déductible, CRDS) */
  addBackToTaxable: z.boolean().default(false),
});

export const bonusSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1).max(120),
  kind: z.enum(["FIXED", "PER_HOUR", "PER_DAY"]),
  amount: money.nullable(),
  subjectToContributions: z.boolean().default(true),
  /** Incluse dans l'assiette de l'IFM / ICCP / précarité */
  includedInEndOfContract: z.boolean().default(true),
});

export const profileParamsSchema = z.object({
  hourlyRate: nullableMoney,
  monthlySalary: nullableMoney,
  monthlyHours: money.nullable().default(null),

  overtimeTiers: z.array(overtimeTierSchema).max(6).default([]),
  complementaryTiers: z.array(complementaryTierSchema).max(4).default([]),

  nightWindow: z.object({ start: hhmm, end: hhmm }).nullable().default(null),
  nightRatePercent: nullablePercent,
  sundayRatePercent: nullablePercent,
  holidayRatePercent: nullablePercent,
  onCallHourlyAmount: nullableMoney,

  ifmPercent: nullablePercent,
  iccpPercent: nullablePercent,
  precarityPercent: nullablePercent,
  /** Versement des indemnités de fin de contrat/mission : chaque mois ou à la fin */
  endOfContractPayment: z.enum(["MONTHLY", "AT_END"]).default("AT_END"),

  socialCeilingMonthly: nullableMoney,
  contributions: z.array(contributionSchema).max(40).default([]),
  withholdingRatePercent: nullablePercent,

  bonuses: z.array(bonusSchema).max(20).default([]),
  mealAllowanceAmount: nullableMoney,
  kmRate: nullableMoney,

  paidLeaveDaysPerMonth: z.number().min(0).max(10).nullable().default(null),
  rttDaysPerMonth: z.number().min(0).max(10).nullable().default(null),
});

export type ProfileParams = z.infer<typeof profileParamsSchema>;
export type OvertimeTier = z.infer<typeof overtimeTierSchema>;
export type ComplementaryTier = z.infer<typeof complementaryTierSchema>;
export type Contribution = z.infer<typeof contributionSchema>;
export type Bonus = z.infer<typeof bonusSchema>;

export function emptyProfileParams(): ProfileParams {
  return profileParamsSchema.parse({});
}

/** Lecture tolérante d'un JSON stocké en base (champs inconnus ignorés, valeurs invalides → défaut). */
export function readProfileParams(raw: unknown): ProfileParams {
  const parsed = profileParamsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : emptyProfileParams();
}

/** Liste des clés scalaires « taux » comparées d'un mois à l'autre pour les alertes de changement. */
export const TRACKED_RATE_KEYS = [
  "hourlyRate",
  "monthlySalary",
  "nightRatePercent",
  "sundayRatePercent",
  "holidayRatePercent",
  "onCallHourlyAmount",
  "ifmPercent",
  "iccpPercent",
  "precarityPercent",
  "socialCeilingMonthly",
  "withholdingRatePercent",
  "mealAllowanceAmount",
  "kmRate",
] as const satisfies readonly (keyof ProfileParams)[];

export const PARAM_LABELS: Record<(typeof TRACKED_RATE_KEYS)[number], string> = {
  hourlyRate: "Taux horaire",
  monthlySalary: "Salaire mensuel",
  nightRatePercent: "Majoration de nuit",
  sundayRatePercent: "Majoration du dimanche",
  holidayRatePercent: "Majoration jour férié",
  onCallHourlyAmount: "Indemnité d'astreinte (par heure)",
  ifmPercent: "IFM",
  iccpPercent: "ICCP",
  precarityPercent: "Indemnité de précarité",
  socialCeilingMonthly: "Plafond mensuel",
  withholdingRatePercent: "Taux de prélèvement à la source",
  mealAllowanceAmount: "Indemnité de panier",
  kmRate: "Indemnité kilométrique",
};
