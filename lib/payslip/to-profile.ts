import { MAX_GROSS_PERCENT, round4 } from "@/lib/payroll/engine";
import type { Bonus, Contribution, ProfileParams } from "@/lib/payroll/profile-schema";
import type { CheckLine } from "./check";
import { labelSimilarity } from "./check";
import { normalizeLabel, percentInLabel, type PayslipTotals } from "./parse";

/**
 * Préremplissage d'un profil de paie depuis les lignes corrigées d'un bulletin — fonction pure.
 * On ne recopie QUE ce qui est lu sur le bulletin ; tout le reste garde la valeur du profil actuel.
 * Le résultat est toujours présenté à l'utilisateur pour validation avant enregistrement.
 */

const abs = (n: number | null) => (n == null ? null : Math.abs(n));
const slug = (s: string) => normalizeLabel(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "ligne";

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  let i = 2;
  while (taken.has(id)) id = `${base}-${i++}`.slice(0, 40);
  taken.add(id);
  return id;
}

export function linesToProfile(lines: CheckLine[], totals: PayslipTotals, base: ProfileParams): ProfileParams {
  const p: ProfileParams = structuredClone(base);
  const first = (code: string) => lines.find((l) => l.code === code);

  const salary = first("BASE_SALARY");
  const hoursLine = first("BASE_HOURS");
  if (salary?.amount != null) {
    p.monthlySalary = abs(salary.amount);
    p.monthlyHours = abs(salary.base) ?? p.monthlyHours;
    p.hourlyRate = null;
  } else if (hoursLine?.rate != null) {
    p.hourlyRate = abs(hoursLine.rate);
    p.monthlySalary = null;
  }
  const hourly = p.hourlyRate ?? (p.monthlySalary != null && p.monthlyHours ? round4(p.monthlySalary / p.monthlyHours) : null);

  /** Majoration en % : lue dans le libellé, sinon déduite du taux horaire majoré. */
  const percentOf = (l: { rawLabel: string; rate: number | null }, kind: "increase" | "premium") => {
    const inLabel = percentInLabel(l.rawLabel);
    if (inLabel != null) return inLabel;
    if (l.rate == null || !hourly) return null;
    const r = Math.abs(l.rate) / hourly;
    return Math.round((kind === "increase" ? r - 1 : r) * 10000) / 100;
  };

  // Heures supplémentaires / complémentaires : on renseigne les majorations des tranches existantes.
  const ot = lines.filter((l) => l.code === "OVERTIME");
  const otPercents = [...new Set(ot.map((l) => percentOf(l, "increase")).filter((x): x is number => x != null))].sort((a, b) => a - b);
  if (otPercents.length && p.overtimeTiers.length) {
    p.overtimeTiers = p.overtimeTiers.map((t, i) => (otPercents.includes(t.ratePercent ?? -1) ? t : { ...t, ratePercent: t.ratePercent ?? otPercents[i] ?? null }));
  }
  const cp = lines.filter((l) => l.code === "COMPLEMENTARY");
  const cpPercents = [...new Set(cp.map((l) => percentOf(l, "increase")).filter((x): x is number => x != null))].sort((a, b) => a - b);
  if (cpPercents.length && p.complementaryTiers.length) {
    p.complementaryTiers = p.complementaryTiers.map((t, i) => ({ ...t, ratePercent: t.ratePercent ?? cpPercents[i] ?? null }));
  }

  const premium = (code: string) => {
    const l = first(code);
    return l ? percentOf(l, "premium") : undefined;
  };
  const night = premium("NIGHT_PREMIUM");
  if (night !== undefined && night !== null) p.nightRatePercent = night;
  const sunday = premium("SUNDAY_PREMIUM");
  if (sunday !== undefined && sunday !== null) p.sundayRatePercent = sunday;
  const holiday = premium("HOLIDAY_PREMIUM");
  if (holiday !== undefined && holiday !== null) p.holidayRatePercent = holiday;

  const rateOf = (code: string) => abs(first(code)?.rate ?? null);
  p.onCallHourlyAmount = rateOf("ON_CALL") ?? p.onCallHourlyAmount;
  p.ifmPercent = rateOf("IFM") ?? p.ifmPercent;
  p.precarityPercent = rateOf("PRECARITY") ?? p.precarityPercent;
  p.iccpPercent = rateOf("ICCP") ?? p.iccpPercent;
  // IFM, précarité ou ICCP payées sur ce bulletin : elles sont versées au fil des mois, pas en une fois à la fin
  if (["IFM", "PRECARITY", "ICCP"].some((code) => (abs(first(code)?.amount ?? null) ?? 0) > 0)) p.endOfContractPayment = "MONTHLY";
  p.withholdingRatePercent = rateOf("PAS") ?? p.withholdingRatePercent;
  p.mealAllowanceAmount = rateOf("MEAL_ALLOWANCE") ?? (first("MEAL_ALLOWANCE")?.base === 1 ? abs(first("MEAL_ALLOWANCE")!.amount) : null) ?? p.mealAllowanceAmount;
  p.kmRate = rateOf("KM_ALLOWANCE") ?? p.kmRate;

  // Primes
  const bonusIds = new Set(p.bonuses.map((b) => b.id));
  for (const l of lines.filter((x) => x.code === "BONUS" && x.amount != null)) {
    const existing = p.bonuses.find((b) => labelSimilarity(b.label, l.rawLabel) >= 0.5);
    if (existing) {
      if (existing.kind === "FIXED") existing.amount = abs(l.amount);
      else if (l.rate != null) existing.amount = abs(l.rate);
      continue;
    }
    if (p.bonuses.length >= 20) break;
    const bonus: Bonus = {
      id: uniqueId(slug(l.rawLabel), bonusIds),
      label: l.rawLabel.slice(0, 120),
      kind: "FIXED",
      amount: abs(l.amount),
      subjectToContributions: true,
      includedInEndOfContract: true,
    };
    p.bonuses.push(bonus);
  }

  // Cotisations : taux salarial et patronal, nature de l'assiette déduite de la base lue
  const gross = totals.gross;
  const contribIds = new Set(p.contributions.map((c) => c.id));
  // Une cotisation du profil ne reçoit qu'une ligne par bulletin : libellé identique d'abord, puis le plus ressemblant
  // (sinon « CSG non imposable » et « CSG/CRDS imposable » se confondraient et leurs taux alterneraient).
  const used = new Set<string>();
  for (const l of lines.filter((x) => x.code === "CONTRIB" && (x.rate != null || x.employerRate != null))) {
    const n = normalizeLabel(l.rawLabel);
    const free = p.contributions.filter((c) => !used.has(c.id));
    const existing =
      free.find((c) => normalizeLabel(c.label) === n) ??
      free
        .map((c) => ({ c, score: labelSimilarity(c.label, l.rawLabel) }))
        .filter((x) => x.score >= 0.6)
        .sort((a, b) => b.score - a.score)[0]?.c;
    const baseAbs = abs(l.base);
    let baseKind: Contribution["baseKind"] = "GROSS";
    let basePercent: number | null = null;
    const ratio = gross && baseAbs != null ? Math.round((baseAbs / gross) * 10_000) / 100 : null;
    if (/\bh supp?\b|heures? sup|\bhs\b|heures? compl/.test(n)) baseKind = "OVERTIME";
    else if (/tranche 2|\bt2\b|tranche b|\btb\b/.test(n)) baseKind = "ABOVE_CEILING";
    else if (/plafon|tranche 1|\bt1\b|tranche a|\bta\b/.test(n) && !/deplafon/.test(n)) baseKind = "CAPPED";
    // Base bien au-dessus du brut : cumul ou autre colonne lue à la place de l'assiette → assiette = brut
    else if (ratio != null && Math.abs(baseAbs! - gross!) > 0.02 && ratio <= MAX_GROSS_PERCENT) {
      baseKind = "GROSS_PERCENT";
      basePercent = ratio;
    }
    if (baseKind === "CAPPED" && gross && baseAbs != null && baseAbs < gross - 0.02) p.socialCeilingMonthly = baseAbs;

    if (existing) {
      used.add(existing.id);
      if (l.rate != null) existing.employeeRate = abs(l.rate);
      if (l.employerRate != null) existing.employerRate = abs(l.employerRate);
      // Assiette enregistrée par une ancienne lecture fautive (cumul pris pour la base, H.Supp. sur le brut) : corrigée
      const broken = existing.baseKind === "GROSS_PERCENT" && (existing.basePercent ?? 0) > MAX_GROSS_PERCENT;
      if (broken || (baseKind === "OVERTIME" && existing.baseKind === "GROSS_PERCENT")) {
        existing.baseKind = baseKind;
        existing.basePercent = basePercent;
      }
      continue;
    }
    if (p.contributions.length >= 40) break;
    const id = uniqueId(slug(l.rawLabel), contribIds);
    used.add(id);
    p.contributions.push({
      id,
      label: l.rawLabel.slice(0, 120),
      baseKind,
      basePercent,
      employeeRate: abs(l.rate),
      employerRate: abs(l.employerRate),
      addBackToTaxable: /non deductible|crds/.test(n),
    });
  }
  return p;
}
