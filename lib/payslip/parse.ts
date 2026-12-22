import { isPayslipCode, PAYSLIP_CODES, type PayslipCode } from "./codes";

/**
 * Parser de bulletin — fonctions pures.
 * Entrée : texte brut (pdf-parse, colonnes séparées par des tabulations, ou OCR, colonnes séparées par des espaces).
 * Sortie : lignes { libellé, base, taux, montant, taux/montant patronal } + code canonique via le dictionnaire.
 */

export type ParsedLine = {
  position: number;
  rawLabel: string;
  code: PayslipCode | null;
  base: number | null;
  rate: number | null;
  amount: number | null;
  employerRate: number | null;
  employerAmount: number | null;
};

export type PayslipTotals = {
  gross: number | null;
  netBeforeTax: number | null;
  netTaxable: number | null;
  withholding: number | null;
  netPaid: number | null;
  hoursPaid: number | null;
};

export type ParsedPayslip = {
  lines: ParsedLine[];
  totals: PayslipTotals;
  /** Mois détecté, « AAAA-MM » */
  period: string | null;
  /** Libellés normalisés sans code (alimentent la file « non reconnus » de l'admin) */
  unrecognized: string[];
};

export type SynonymRule = { pattern: string; code: string; isRegex?: boolean };

/** Minuscules, sans accents ni ponctuation, espaces simples. */
export function normalizeLabel(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9%]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Compile le dictionnaire : le motif le plus long (le plus spécifique) l'emporte. */
export function compileSynonyms(rules: SynonymRule[]): (label: string) => PayslipCode | null {
  const compiled = rules
    .filter((r) => isPayslipCode(r.code) && r.pattern.trim())
    .map((r) => {
      let re: RegExp | null = null;
      try {
        re = r.isRegex ? new RegExp(r.pattern, "i") : new RegExp(`(^| )${escapeRe(normalizeLabel(r.pattern))}`);
      } catch {
        re = null;
      }
      return { re, code: r.code as PayslipCode, weight: r.pattern.length };
    })
    .filter((r): r is { re: RegExp; code: PayslipCode; weight: number } => r.re !== null)
    .sort((a, b) => b.weight - a.weight);
  return (label) => {
    const n = normalizeLabel(label);
    if (!n) return null;
    return compiled.find((r) => r.re.test(n))?.code ?? null;
  };
}

/** Nombre au format français (« 1 801,84 », « 1.801,84 », « 12,50- ») ou OCR (« 1801.84 »). */
export function parseFrenchNumber(raw: string): number | null {
  let s = raw.replace(/[\s\u00a0\u202f€%]/g, "");
  if (!s) return null;
  let negative = false;
  if (/^[-−–]/.test(s)) {
    negative = true;
    s = s.slice(1);
  } else if (/[-−–]$/.test(s)) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;
  if (s.includes(",") && s.includes(".")) {
    if (s.lastIndexOf(",") < s.lastIndexOf(".")) return null;
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (s.includes(",")) {
    if ((s.match(/,/g) ?? []).length > 1) return null;
    s = s.replace(",", ".");
  } else if (s.includes(".")) {
    if (/^\d{1,3}(\.\d{3})+$/.test(s) && (s.match(/\./g) ?? []).length > 1) s = s.replace(/\./g, "");
    else if ((s.match(/\./g) ?? []).length > 1) return null;
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/** Pourcentage écrit dans un libellé (« Heures sup. 25 % » → 25). */
export function percentInLabel(label: string): number | null {
  const m = label.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/);
  return m ? Number(m[1].replace(",", ".")) : null;
}

type Tok = { text: string; value: number; decimal: boolean; percent: boolean };

const NUM_TOKEN = /^[-−–]?\d[\d.,]*[-−–]?%?$|^[-−–]?\d[\d.,]*\s?€$/;

function tokenize(cellOrWord: string): Tok | null {
  const t = cellOrWord.trim();
  if (!t || !NUM_TOKEN.test(t.replace(/[\s\u00a0\u202f]/g, ""))) return null;
  const value = parseFrenchNumber(t);
  if (value == null) return null;
  return { text: t, value, decimal: /[.,]\d/.test(t), percent: t.includes("%") };
}

/** Sépare libellé et colonnes numériques d'une ligne de texte. */
export function splitLine(raw: string): { label: string; nums: Tok[] } {
  // « Pour info -> 109,990 13,54 » (valorisation informative des heures sup) : hors colonnes de la ligne
  const line = raw.replace(/\u00a0|\u202f/g, " ").replace(/\s*pour info\s*-*>?.*$/i, "").trim();
  if (line.includes("\t")) {
    const cells = line.split("\t").map((c) => c.trim()).filter(Boolean);
    const labelParts: string[] = [];
    const nums: Tok[] = [];
    for (const c of cells) {
      const tok = tokenize(c);
      if (tok && labelParts.length) {
        nums.push(tok);
        continue;
      }
      if (!tok && nums.length === 0) {
        // Une cellule texte peut se terminer par des nombres collés (« Heures normales 151,67 »)
        const inner = splitLine(c);
        labelParts.push(inner.label);
        nums.push(...inner.nums);
        continue;
      }
      if (!tok) continue; // texte après les nombres : ignoré (ex. « € »)
      labelParts.push(c);
    }
    return { label: labelParts.join(" ").trim(), nums };
  }

  // Sans tabulation (OCR) : on lit les mots depuis la fin tant qu'ils sont numériques.
  const words = line.split(/\s+/);
  const tail: string[] = [];
  while (words.length > 1) {
    const w = words[words.length - 1];
    if (w === "€") {
      words.pop();
      continue;
    }
    if (w === "%") {
      // « 25 % » : le signe appartient au mot précédent
      words.pop();
      if (words.length > 1) words[words.length - 1] = `${words[words.length - 1]}%`;
      continue;
    }
    if (!tokenize(w)) break;
    tail.unshift(words.pop()!);
  }
  // Fusion des milliers séparés par une espace : « 1 801,84 »
  const merged: string[] = [];
  for (let i = 0; i < tail.length; i++) {
    let cur = tail[i];
    while (/^\d{1,3}$/.test(cur.replace(/[-−–]/g, "")) && i + 1 < tail.length && /^\d{3}([.,]\d+)?[-−–]?%?$/.test(tail[i + 1])) {
      cur = `${cur} ${tail[i + 1]}`;
      i++;
    }
    merged.push(cur);
  }
  return { label: words.join(" ").trim(), nums: merged.map(tokenize).filter((t): t is Tok => t !== null) };
}

const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(0.02, Math.abs(b) * 0.002);

function consistent(base: number, rate: number, amount: number): boolean {
  const b = Math.abs(base);
  const r = Math.abs(rate);
  const a = Math.abs(amount);
  return a > 0 && (close(b * r, a) || close((b * r) / 100, a));
}

type Cols = Pick<ParsedLine, "base" | "rate" | "amount" | "employerRate" | "employerAmount"> & { labelSuffix: string };

/** Affecte les nombres aux colonnes base / taux / montant / patronal, en vérifiant base × taux ≈ montant. */
export function assignColumns(nums: Tok[]): Cols {
  const none: Cols = { base: null, rate: null, amount: null, employerRate: null, employerAmount: null, labelSuffix: "" };
  const v = nums.map((n) => n.value);
  if (v.length === 0) return none;
  if (v.length === 1) return { ...none, amount: v[0] };
  if (v.length === 2) {
    if (nums[0].percent) return { ...none, rate: v[0], amount: v[1] };
    return { ...none, base: v[0], amount: v[1] };
  }
  for (let i = 0; i + 2 < v.length; i++) {
    if (!consistent(v[i], v[i + 1], v[i + 2])) continue;
    const lead = nums.slice(0, i);
    // Les entiers avant la base appartiennent au libellé (« Tranche 1 »)
    if (!lead.every((t) => !t.decimal || t.percent)) continue;
    const rest = v.slice(i + 3);
    return {
      base: v[i],
      rate: v[i + 1],
      amount: v[i + 2],
      employerRate: rest.length >= 2 ? rest[0] : null,
      employerAmount: rest.length >= 2 ? rest[1] : (rest[0] ?? null),
      labelSuffix: lead.map((t) => t.text).join(" "),
    };
  }
  // « Tranche 1 166,32 » : le « 1 » du libellé a été lu comme chiffre des milliers de la base
  const glued = /^(\d{1,3})[\s\u00a0\u202f](\d{3}[.,]\d+)$/.exec(nums[0].text);
  if (glued && v.length >= 3) {
    const base = parseFrenchNumber(glued[2]);
    if (base != null && consistent(base, v[1], v[2])) {
      const rest = v.slice(3);
      return { base, rate: v[1], amount: v[2], employerRate: rest.length >= 2 ? rest[0] : null, employerAmount: rest.length >= 2 ? rest[1] : (rest[0] ?? null), labelSuffix: glued[1] };
    }
  }
  // Pas de triplet cohérent : ordre des colonnes par défaut (corrigeable à l'écran)
  return { base: v[0], rate: v[1], amount: v[2], employerRate: v[3] ?? null, employerAmount: v[4] ?? null, labelSuffix: "" };
}

const MONTHS = ["janvier", "fevrier", "mars", "avril", "mai", "juin", "juillet", "aout", "septembre", "octobre", "novembre", "decembre"];

/** Mois de paie détecté dans le texte (« Période du 01/03/2026 au 31/03/2026 », « Mars 2026 »). */
export function detectPeriod(text: string): string | null {
  // Plusieurs périodes (intérim : une par mission, « rappel période antérieure ») : la plus récente est le mois de paie.
  const ranges = [...text.matchAll(/p[ée]riode du\s*(\d{2})[/.-](\d{2})[/.-](\d{4})/gi)].map((m) => `${m[3]}-${m[2]}`);
  if (ranges.length) return ranges.sort().at(-1)!;
  const range = text.match(/(?:du|periode|période)[^\d]{0,20}(\d{2})[/.-](\d{2})[/.-](\d{4})/i);
  if (range) return `${range[3]}-${range[2]}`;
  const norm = normalizeLabel(text);
  const named = norm.match(new RegExp(`\\b(${MONTHS.join("|")}) (20\\d{2})\\b`));
  if (named) return `${named[2]}-${String(MONTHS.indexOf(named[1]) + 1).padStart(2, "0")}`;
  const slash = text.match(/\b(0[1-9]|1[0-2])[/.-](20\d{2})\b/);
  if (slash) return `${slash[2]}-${slash[1]}`;
  return null;
}

const MONEY_LIKE = /\d[.,]\d{2}\b/;

export function totalsFromLines(lines: ParsedLine[]): PayslipTotals {
  const first = (code: PayslipCode) => lines.find((l) => l.code === code);
  const amt = (code: PayslipCode) => {
    const l = first(code);
    return l ? (l.amount ?? l.base) : null;
  };
  const pas = first("PAS");
  const hours = first("HOURS_PAID");
  return {
    gross: amt("TOTAL_GROSS"),
    netBeforeTax: amt("NET_BEFORE_TAX"),
    netTaxable: amt("NET_TAXABLE"),
    withholding: pas?.amount != null ? Math.abs(pas.amount) : null,
    netPaid: amt("NET_PAID"),
    hoursPaid: hours ? (hours.base ?? hours.amount) : null,
  };
}

/** Analyse complète d'un texte de bulletin. */
export function parsePayslipText(text: string, rules: SynonymRule[]): ParsedPayslip {
  const match = compileSynonyms(rules);
  // Tableau sans colonne « taux employeur » (Base | Taux salarial | Part salarié | Part employeur) : une
  // cotisation avec la base et un seul montant, sans taux salarial, n'a qu'une part employeur.
  const employerOnlyAmounts = /taux salari\w*\s+part salari\w*\s+part employeur/.test(normalizeLabel(text));
  const lines: ParsedLine[] = [];
  const unrecognized = new Set<string>();
  for (const raw of text.split(/\r?\n/)) {
    if (!MONEY_LIKE.test(raw)) continue;
    const { label, nums } = splitLine(raw);
    if (!nums.length || !/[a-zA-ZÀ-ÿ]{2}/.test(label) || label.length > 160) continue;
    if (!nums.some((n) => n.decimal)) continue;
    const code = match(label);
    const cols = assignColumns(nums);
    if (employerOnlyAmounts && code === "CONTRIB" && !nums.some((n) => n.percent)) {
      if (nums.length === 1) Object.assign(cols, { base: cols.amount, amount: null });
      else if (nums.length === 2) Object.assign(cols, { employerAmount: cols.amount, amount: null });
    }
    const rawLabel = `${label}${cols.labelSuffix ? ` ${cols.labelSuffix}` : ""}`.slice(0, 255);
    lines.push({
      position: lines.length,
      rawLabel,
      code: code ?? (cols.labelSuffix ? match(rawLabel) : null),
      base: cols.base,
      rate: cols.rate,
      amount: cols.amount,
      employerRate: cols.employerRate,
      employerAmount: cols.employerAmount,
    });
    if (!lines[lines.length - 1].code) {
      const n = normalizeLabel(rawLabel).replace(/\d+/g, "").replace(/\s+/g, " ").trim();
      if (n.length >= 3) unrecognized.add(n.slice(0, 191));
    }
  }
  return { lines, totals: totalsFromLines(lines), period: detectPeriod(text), unrecognized: [...unrecognized] };
}

export function codeLabel(code: string | null | undefined): string {
  return isPayslipCode(code) ? PAYSLIP_CODES[code].label : "Non reconnu";
}
