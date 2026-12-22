import type { ExpectedLine, PayrollResult } from "@/lib/payroll/engine";
import { round2 } from "@/lib/payroll/engine";
import { HOUR_CODES, isPayslipCode, kindOf, PAYSLIP_CODES } from "./codes";
import { normalizeLabel, percentInLabel, type PayslipTotals } from "./parse";

/**
 * Vérificateur de bulletin — fonction pure.
 * Compare le bulletin (lignes lues puis corrigées) à lui-même (base × taux, sommes),
 * à la paie attendue (moteur de paie, depuis les pointages et le profil) et au bulletin précédent.
 */

export type CheckLine = {
  position: number;
  rawLabel: string;
  code: string | null;
  base: number | null;
  rate: number | null;
  amount: number | null;
  employerRate: number | null;
  employerAmount: number | null;
};

export type FindingStatus = "OK" | "MISMATCH" | "MISSING" | "UNCONFIGURED";

export type Finding = {
  code: string;
  status: FindingStatus;
  label: string;
  expected: number | null;
  actual: number | null;
  explanation: string;
  group: "ARITHMETIC" | "TOTALS" | "HOURS" | "EXPECTED" | "RATE_CHANGE";
};

export type CheckInput = {
  lines: CheckLine[];
  totals: PayslipTotals;
  /** Paie attendue du même contrat et du même mois (null : pas de contrat rattaché) */
  expected: PayrollResult | null;
  /** Lignes du bulletin précédent du même contrat */
  previous?: { lines: CheckLine[]; monthLabel: string } | null;
  toleranceCents: number;
};

export type CheckResult = { findings: Finding[]; score: number | null; summary: string; counts: Record<FindingStatus, number> };

const eur = (n: number) => `${n.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const num = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 4 });
const hours = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} h`;

/** Indice de ressemblance entre deux libellés (mots communs / mots distincts). */
export function labelSimilarity(a: string, b: string): number {
  const ta = new Set(normalizeLabel(a).split(" ").filter((w) => w.length > 1 && !/^\d+$/.test(w)));
  const tb = new Set(normalizeLabel(b).split(" ").filter((w) => w.length > 1 && !/^\d+$/.test(w)));
  if (!ta.size || !tb.size) return 0;
  let common = 0;
  for (const w of ta) if (tb.has(w)) common++;
  return common / new Set([...ta, ...tb]).size;
}

const isDeduction = (code: string | null) => {
  const k = kindOf(code);
  return k === "CONTRIBUTION" || k === "TAX" || k === "DEDUCTION" || k === "ADVANCE";
};

/** Montant signé utile : retenues en valeur absolue, rémunérations telles quelles. */
const value = (l: CheckLine) => (l.amount == null ? null : isDeduction(l.code) ? Math.abs(l.amount) : l.amount);

function arithmetic(lines: CheckLine[], tol: number, within: (a: number, b: number) => boolean): Finding[] {
  const out: Finding[] = [];
  for (const l of lines) {
    if (l.base == null || l.rate == null || l.amount == null) continue;
    const k = kindOf(l.code);
    if (k === "TOTAL" || k === "IGNORE" || k === "DEDUCTION" || k === "ADVANCE") continue;
    const absolute = round2(Math.abs(l.base * l.rate));
    const percent = round2(Math.abs((l.base * l.rate) / 100));
    const actual = Math.abs(l.amount);
    const percentFirst = isPayslipCode(l.code) ? PAYSLIP_CODES[l.code].percent : Math.abs(actual - percent) < Math.abs(actual - absolute);
    const expected = percentFirst ? percent : absolute;
    const ok = within(expected, actual);
    out.push({
      code: `ARITH:${l.position}`,
      status: ok ? "OK" : "MISMATCH",
      label: l.rawLabel,
      expected,
      actual,
      group: "ARITHMETIC",
      explanation: ok
        ? `${num(l.base)} × ${num(l.rate)}${percentFirst ? " %" : ""} = ${eur(expected)} : le calcul de la ligne est juste.`
        : `${num(l.base)} × ${num(l.rate)}${percentFirst ? " %" : ""} donne ${eur(expected)}, mais le bulletin indique ${eur(actual)} (écart de ${eur(Math.abs(round2(actual - expected)))}, tolérance ${eur(tol)}).`,
    });
  }
  return out;
}

function totals(lines: CheckLine[], t: PayslipTotals, tol: number, within: (a: number, b: number) => boolean): Finding[] {
  const out: Finding[] = [];
  const unknown = lines.filter((l) => !l.code && l.amount != null).length;
  const hint = unknown ? ` ${unknown} ligne(s) non reconnue(s) peuvent expliquer l'écart : indiquez leur nature dans la correction.` : "";
  const sumOf = (pick: (l: CheckLine) => boolean) => round2(lines.filter(pick).reduce((s, l) => s + (value(l) ?? 0), 0));
  const remuneration = lines.filter((l) => ["REMUNERATION", "END_OF_CONTRACT"].includes(kindOf(l.code) ?? ""));
  // Mise en CET : épargne retirée du brut
  const gross = round2(sumOf((l) => remuneration.includes(l)) - sumOf((l) => kindOf(l.code) === "DEDUCTION"));
  const advances = sumOf((l) => kindOf(l.code) === "ADVANCE");
  // Réduction salariale (heures sup) : vient en moins des cotisations
  const contributions = round2(sumOf((l) => l.code === "CONTRIB") - sumOf((l) => l.code === "CONTRIB_RELIEF"));
  const pas = sumOf((l) => l.code === "PAS");
  const expenses = sumOf((l) => kindOf(l.code) === "EXPENSE");

  const push = (code: string, label: string, expected: number, actual: number | null, what: string) => {
    if (actual == null) {
      out.push({ code, status: "MISSING", label, expected, actual: null, group: "TOTALS", explanation: `${label} n'a pas été trouvé sur le bulletin : saisissez-le dans la correction pour contrôler ${what}.` });
      return;
    }
    const ok = within(expected, actual);
    out.push({
      code,
      status: ok ? "OK" : "MISMATCH",
      label,
      expected,
      actual,
      group: "TOTALS",
      explanation: ok
        ? `La somme ${what} (${eur(expected)}) correspond au bulletin.`
        : `La somme ${what} donne ${eur(expected)}, le bulletin affiche ${eur(actual)} (écart de ${eur(Math.abs(round2(actual - expected)))}, tolérance ${eur(tol)}).${hint}`,
    });
  };

  if (remuneration.length) push("SUM_GROSS", "Salaire brut", gross, t.gross, "des lignes de rémunération");
  if (t.gross != null && (contributions > 0 || t.netBeforeTax != null)) {
    push("SUM_NET", "Net avant impôt", round2(t.gross - contributions - advances), t.netBeforeTax, advances ? "« brut − cotisations salariales − acompte déjà versé »" : "« brut − cotisations salariales »");
  }
  if (t.netBeforeTax != null && t.netPaid != null) {
    push("SUM_NET_PAID", "Net payé", round2(t.netBeforeTax - pas + expenses), t.netPaid, "« net avant impôt − prélèvement à la source + frais »");
  }
  return out;
}

function hoursCheck(lines: CheckLine[], t: PayslipTotals, expected: PayrollResult | null): Finding[] {
  if (!expected) return [];
  const hourLines = lines.filter((l) => (HOUR_CODES as string[]).includes(l.code ?? "") && l.base != null);
  const salary = lines.find((l) => l.code === "BASE_SALARY" && l.base != null);
  let paid: number | null = t.hoursPaid;
  if (paid == null && (hourLines.length || salary)) {
    paid = round2(hourLines.reduce((s, l) => s + Math.abs(l.base ?? 0), 0) + (salary ? Math.abs(salary.base ?? 0) : 0));
  }
  const tracked = expected.hoursPaid;
  if (paid == null) {
    return [{ code: "HOURS", status: "MISSING", label: "Heures payées", expected: tracked, actual: null, group: "HOURS", explanation: "Aucune ligne d'heures n'a été trouvée sur le bulletin : impossible de comparer avec vos pointages." }];
  }
  const ok = Math.abs(paid - tracked) <= 0.05;
  return [
    {
      code: "HOURS",
      status: ok ? "OK" : "MISMATCH",
      label: "Heures payées / heures pointées",
      expected: tracked,
      actual: paid,
      group: "HOURS",
      explanation: ok
        ? `Le bulletin paie ${hours(paid)}, comme vos pointages.`
        : paid < tracked
          ? `Vos pointages donnent ${hours(tracked)} payables, le bulletin n'en paie que ${hours(paid)} : il manque ${hours(round2(tracked - paid))}.`
          : `Le bulletin paie ${hours(paid)} alors que vos pointages en donnent ${hours(tracked)} : vérifiez qu'aucun pointage ne manque.`,
    },
  ];
}

/** Rattache chaque ligne attendue à une ou plusieurs lignes du bulletin. */
function matchExpected(expected: ExpectedLine[], lines: CheckLine[]): Map<ExpectedLine, CheckLine[]> {
  const used = new Set<CheckLine>();
  const out = new Map<ExpectedLine, CheckLine[]>();
  const take = (e: ExpectedLine, found: CheckLine[]) => {
    found.forEach((l) => used.add(l));
    out.set(e, found);
  };
  const free = (code: string) => lines.filter((l) => l.code === code && !used.has(l));

  for (const e of expected) {
    if (["BASE_HOURS", "BASE_SALARY", "NIGHT_PREMIUM", "SUNDAY_PREMIUM", "HOLIDAY_PREMIUM", "ON_CALL", "IFM", "PRECARITY", "ICCP", "PAS", "MEAL_ALLOWANCE", "KM_ALLOWANCE"].includes(e.code)) {
      take(e, free(e.code));
      continue;
    }
    if (e.code.startsWith("OVERTIME_T") || e.code.startsWith("COMPLEMENTARY_T")) {
      const code = e.code.startsWith("OVERTIME") ? "OVERTIME" : "COMPLEMENTARY";
      const pct = percentInLabel(e.label);
      const candidates = free(code);
      const byPct = pct == null ? [] : candidates.filter((l) => percentInLabel(l.rawLabel) === pct);
      if (byPct.length) take(e, byPct);
      else {
        const unlabeled = candidates.filter((l) => percentInLabel(l.rawLabel) == null).sort((a, b) => (a.rate ?? 0) - (b.rate ?? 0));
        take(e, unlabeled.slice(0, 1));
      }
      continue;
    }
    if (e.code.startsWith("BONUS:") || e.code.startsWith("CONTRIB:")) {
      const code = e.code.startsWith("BONUS:") ? "BONUS" : "CONTRIB";
      const candidates = free(code)
        .map((l) => ({ l, s: labelSimilarity(l.rawLabel, e.label) }))
        .filter((x) => x.s >= 0.5)
        .sort((a, b) => b.s - a.s);
      take(e, candidates.slice(0, 1).map((x) => x.l));
      continue;
    }
    take(e, []);
  }
  return out;
}

function expectedChecks(expected: PayrollResult | null, lines: CheckLine[], within: (a: number, b: number) => boolean): Finding[] {
  if (!expected) return [];
  const out: Finding[] = [];
  const relevant = expected.lines.filter((l) => l.category !== "EXPENSE" || l.code !== "OTHER_EXPENSES");
  const matches = matchExpected(relevant, lines);
  for (const e of relevant) {
    const code = `EXPECTED:${e.code}`;
    if (e.status === "DEFERRED") continue;
    if (e.status === "UNCONFIGURED") {
      out.push({
        code,
        status: "UNCONFIGURED",
        label: e.label,
        expected: null,
        actual: null,
        group: "EXPECTED",
        explanation: `${e.note ?? "Paramètre manquant"} : ligne non contrôlée. Saisissez le taux dans votre profil de paie pour la vérifier.`,
      });
      continue;
    }
    const exp = e.amount ?? 0;
    const found = matches.get(e) ?? [];
    if (!found.length) {
      if (Math.abs(exp) < 0.005) continue;
      out.push({
        code,
        status: "MISSING",
        label: e.label,
        expected: exp,
        actual: null,
        group: "EXPECTED",
        explanation: `D'après vos heures et votre profil, le bulletin devrait contenir « ${e.label} » pour ${eur(exp)}. Aucune ligne correspondante n'a été trouvée.`,
      });
      continue;
    }
    const actual = round2(found.reduce((s, l) => s + (value(l) ?? 0), 0));
    const ok = within(exp, actual);
    const deduction = e.category === "CONTRIBUTION" || e.category === "TAX";
    const against = deduction ? actual > exp : actual < exp;
    const foundRate = found.length === 1 ? found[0].rate : null;
    const rateNote =
      !ok && foundRate != null && e.rate != null && Math.abs(Math.abs(foundRate) - e.rate) > 1e-4
        ? ` Le taux appliqué est ${num(Math.abs(foundRate))} au lieu de ${num(e.rate)}.`
        : !ok && found.length === 1 && found[0].base != null && e.base != null && Math.abs(Math.abs(found[0].base) - e.base) > 0.005
          ? ` La base retenue est ${num(Math.abs(found[0].base))} au lieu de ${num(e.base)}.`
          : "";
    out.push({
      code,
      status: ok ? "OK" : "MISMATCH",
      label: e.label,
      expected: exp,
      actual,
      group: "EXPECTED",
      explanation: ok
        ? `Montant conforme à votre profil de paie (${eur(exp)}).`
        : `Attendu ${eur(exp)}, payé ${eur(actual)} : écart de ${eur(Math.abs(round2(actual - exp)))} ${against ? "en votre défaveur" : "en votre faveur"}.${rateNote}`,
    });
  }
  return out;
}

const rateKey = (l: CheckLine) => {
  if (!l.code || l.rate == null) return null;
  const k = kindOf(l.code);
  if (k === "TOTAL" || k === "IGNORE") return null;
  if (["CONTRIB", "BONUS"].includes(l.code)) return `${l.code}:${normalizeLabel(l.rawLabel).replace(/\d+([.,]\d+)?/g, "").trim()}`;
  if (["OVERTIME", "COMPLEMENTARY"].includes(l.code)) return `${l.code}:${percentInLabel(l.rawLabel) ?? "?"}`;
  return l.code;
};

function rateChanges(lines: CheckLine[], previous: CheckInput["previous"]): Finding[] {
  if (!previous) return [];
  const before = new Map<string, CheckLine>();
  for (const l of previous.lines) {
    const k = rateKey(l);
    if (k && !before.has(k)) before.set(k, l);
  }
  const out: Finding[] = [];
  const seen = new Set<string>();
  for (const l of lines) {
    const k = rateKey(l);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const p = before.get(k);
    if (!p || p.rate == null || l.rate == null) continue;
    if (Math.abs(Math.abs(p.rate) - Math.abs(l.rate)) < 1e-6) continue;
    out.push({
      code: `RATE_CHANGE:${k}`.slice(0, 60),
      status: "MISMATCH",
      label: `Taux modifié : ${l.rawLabel}`,
      expected: Math.abs(p.rate),
      actual: Math.abs(l.rate),
      group: "RATE_CHANGE",
      explanation: `Le taux est passé de ${num(Math.abs(p.rate))} à ${num(Math.abs(l.rate))} depuis le bulletin de ${previous.monthLabel}. Ce n'est pas forcément une erreur (revalorisation, nouveau taux d'impôt…), mais vérifiez que c'est justifié.`,
    });
  }
  return out;
}

export function checkPayslip(input: CheckInput): CheckResult {
  const tol = Math.max(0, input.toleranceCents) / 100;
  const within = (a: number, b: number) => Math.abs(a - b) <= tol + 1e-9;
  // Aucun pointage sur le mois (et pas de salaire mensualisé) : la comparaison n'aurait pas de sens.
  const noHours = input.expected != null && input.expected.hoursPaid === 0;
  const expected = noHours ? null : input.expected;
  const findings = [
    ...(noHours
      ? [
          {
            code: "EXPECTED:NO_HOURS",
            status: "UNCONFIGURED" as const,
            label: "Comparaison avec vos heures",
            expected: null,
            actual: null,
            group: "EXPECTED" as const,
            explanation: "Aucun pointage n'est enregistré pour ce contrat sur ce mois : pointez vos heures pour comparer le bulletin à ce que vous avez réellement travaillé.",
          },
        ]
      : []),
    ...expectedChecks(expected, input.lines, within),
    ...hoursCheck(input.lines, input.totals, expected),
    ...totals(input.lines, input.totals, tol, within),
    ...arithmetic(input.lines, tol, within),
    ...rateChanges(input.lines, input.previous),
  ];
  const counts: Record<FindingStatus, number> = { OK: 0, MISMATCH: 0, MISSING: 0, UNCONFIGURED: 0 };
  for (const f of findings) counts[f.status]++;
  const checked = counts.OK + counts.MISMATCH + counts.MISSING;
  const score = checked ? Math.round((100 * counts.OK) / checked) : null;
  const parts = [
    `${counts.OK} contrôle(s) conforme(s)`,
    counts.MISMATCH && `${counts.MISMATCH} écart(s)`,
    counts.MISSING && `${counts.MISSING} élément(s) manquant(s)`,
    counts.UNCONFIGURED && `${counts.UNCONFIGURED} ligne(s) non paramétrée(s)`,
  ].filter(Boolean);
  const summary = checked ? parts.join(", ") + "." : "Rien n'a pu être contrôlé : complétez la correction des lignes ou votre profil de paie.";
  return { findings, score, summary, counts };
}

/** Groupe d'un constat à partir de son code (le groupe n'est pas stocké en base). */
export function groupOf(code: string): Finding["group"] {
  if (code.startsWith("ARITH:")) return "ARITHMETIC";
  if (code.startsWith("SUM_")) return "TOTALS";
  if (code === "HOURS") return "HOURS";
  if (code.startsWith("RATE_CHANGE:")) return "RATE_CHANGE";
  return "EXPECTED";
}
