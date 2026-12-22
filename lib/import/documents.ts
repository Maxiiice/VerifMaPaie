import { normalizeLabel, parseFrenchNumber } from "@/lib/payslip/parse";

/**
 * Lecture des documents d'un import initial — fonctions pures, testées.
 * Tout est heuristique : le résultat est toujours présenté dans un récapitulatif à valider.
 */

export type ContractType = "INTERIM" | "CDI" | "CDD" | "TEMPS_PARTIEL" | "SAISONNIER" | "APPRENTI";
export type DocKind = "PAYSLIP" | "CONTRACT" | "UNKNOWN";

export type ContractGuess = {
  type: ContractType | null;
  employerName: string | null;
  clientCompany: string | null;
  siren: string | null;
  startDate: string | null;
  endDate: string | null;
  weeklyHours: number | null;
  hourlyRate: number | null;
  monthlySalary: number | null;
  /** Numéro du contrat (ou de la mission), quand il est imprimé : sert à découper un PDF qui en regroupe plusieurs. */
  contractNumber?: string | null;
};

export type PayslipFacts = { employerName: string | null; clientCompany: string | null; siren: string | null };

const PAYSLIP_WORDS = ["bulletin de paie", "bulletin de salaire", "net a payer", "net paye", "salaire brut", "total brut", "net imposable", "cotisations", "net avant impot", "prelevement a la source"];
const CONTRACT_WORDS = [
  "contrat de travail",
  "contrat de mission",
  "contrat a duree",
  "periode d essai",
  "le salarie",
  "entreprise utilisatrice",
  "conclu entre",
  "il a ete convenu",
  "article",
  "fait en deux exemplaires",
  "duree du travail",
  "lieu de travail",
  "motif du recours",
];

/** Bulletin, contrat ou document non reconnu, d'après les mots caractéristiques. */
export function classifyDocument(text: string): DocKind {
  const n = normalizeLabel(text);
  const score = (words: string[]) => words.reduce((s, w) => s + (n.includes(w) ? 1 : 0), 0);
  const p = score(PAYSLIP_WORDS);
  const c = score(CONTRACT_WORDS);
  if (p >= 2 && p >= c) return "PAYSLIP";
  if (c >= 2) return "CONTRACT";
  if (p === 1 && c === 0) return "PAYSLIP";
  return "UNKNOWN";
}

const ADDRESS = /^\d{1,4}(?:\s*(?:bis|ter))?,?\s+(?:rue|avenue|av\.?|bd|boulevard|chemin|place|all[ée]e|route|impasse|quai|cours|zone|za|zi|parc|lieu-dit)\b/i;
/** En-têtes de tableau et mentions légales répétés en haut des pages extraites. */
const HEADER_NOISE = /el[ée]ments du revenu|base\s+taux|cotisations\s+val|dans votre int[ée]r[êe]t|pour la d[ée]finition|^brut\b|net a payer|bulletin/i;
const LEGAL_FORM = /\b(sas|sasu|sarl|eurl|sa|snc|sca|scop|selarl)\b/i;
const clean = (s: string) =>
  s
    .replace(/\(.*?\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:,.-]+|[\s:,.;-]+$/g, "")
    .trim()
    .slice(0, 160) || null;

function firstMatch(text: string, res: RegExp[]): string | null {
  for (const re of res) {
    const m = re.exec(text);
    if (m?.[1]) {
      const v = clean(m[1]);
      if (v && v.length >= 2) return v;
    }
  }
  return null;
}

/** SIREN (9 premiers chiffres du SIRET ou numéro SIREN). */
export function detectSiren(text: string): string | null {
  const m = /\b(?:siret|siren)\b\D{0,12}((?:\d[ .]?){9,14})/i.exec(text);
  if (!m) return null;
  const digits = m[1].replace(/\D/g, "");
  return digits.length >= 9 ? digits.slice(0, 9) : null;
}

const toKey = (d: string, m: string, y: string) => `${y.length === 2 ? `20${y}` : y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
const DATE = String.raw`(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})`;

function dateAfter(text: string, words: string[]): string | null {
  for (const w of words) {
    const m = new RegExp(`${w}[^\\d\\n]{0,25}${DATE}`, "i").exec(text);
    if (m) return toKey(m[1], m[2], m[3]);
  }
  return null;
}

function contractType(n: string): ContractType | null {
  if (/contrat de mission|travail temporaire|entreprise utilisatrice|interimaire/.test(n)) return "INTERIM";
  if (/apprentissage|apprenti/.test(n)) return "APPRENTI";
  if (/saisonnier/.test(n)) return "SAISONNIER";
  if (/duree determinee|\bcdd\b/.test(n)) return "CDD";
  if (/temps partiel/.test(n)) return "TEMPS_PARTIEL";
  if (/duree indeterminee|\bcdi\b/.test(n)) return "CDI";
  return null;
}

/** Champs d'un contrat de travail ou de mission. */
export function parseContractText(text: string): ContractGuess {
  const n = normalizeLabel(text);
  const employerName = firstMatch(text, [
    /entreprise de travail temporaire\s*:?\s*([^\n,]+)/i,
    /(?:employeur|raison sociale|agence)\s*:\s*([^\n,]+)/i,
    /\bentre\s*:?\s*(?:la soci[ée]t[ée]|l['’]entreprise)?\s*([^\n,]+?)(?:,|\n|\s+(?:dont|sise|situ[ée]e|ayant|immatricul))/i,
    /\bla soci[ée]t[ée]\s+([^\n,]+)/i,
  ]);
  const clientCompany = firstMatch(text, [/entreprise utilisatrice\s*:?\s*([^\n,]+)/i, /\bclient\s*:\s*([^\n,]+)/i]);

  const range = new RegExp(`\\bdu\\s+${DATE}\\s+au\\s+${DATE}`, "i").exec(text);
  const startDate =
    dateAfter(text, ["date de d[ée]but", "d[ée]but de (?:la )?mission", "date d['’]embauche", "[àa] compter du", "prendra effet le", "commencera le"]) ??
    (range ? toKey(range[1], range[2], range[3]) : null);
  const endDate =
    dateAfter(text, ["date de fin", "fin de (?:la )?mission", "prendra fin le", "jusqu['’]au", "se terminera le", "terme le"]) ??
    (range ? toKey(range[4], range[5], range[6]) : null);

  const hoursM =
    /dur[ée]e hebdomadaire[^\d\n]{0,30}(\d{1,2}(?:[.,]\d{1,2})?)/i.exec(text) ??
    /(\d{1,2}(?:[.,]\d{1,2})?)\s*h(?:eures?)?\s*(?:par semaine|hebdomadaires?)/i.exec(text);
  const weeklyHours = hoursM ? parseFrenchNumber(hoursM[1]) : null;

  const hourlyM = /taux horaire[^\d\n]{0,40}(\d{1,3}(?:[.,]\d{2,4}))/i.exec(text);
  const monthlyM = /(?:salaire|r[ée]mun[ée]ration)[^\d\n]{0,25}(?:brut[^\d\n]{0,10})?mensuel[^\d\n]{0,30}(\d[\d  .]{0,9}[.,]\d{2})/i.exec(text);

  return {
    type: contractType(n),
    employerName,
    clientCompany,
    siren: detectSiren(text),
    startDate,
    endDate,
    weeklyHours: weeklyHours != null && weeklyHours >= 1 && weeklyHours <= 60 ? weeklyHours : null,
    hourlyRate: hourlyM ? parseFrenchNumber(hourlyM[1]) : null,
    monthlySalary: monthlyM ? parseFrenchNumber(monthlyM[1]) : null,
    contractNumber: contractNumberOf(text),
  };
}

const CONTRACT_NUMBER = [
  /contrat(?:\s+de\s+(?:mission|travail)(?:\s+temporaire)?)?\s*(?:n\s*(?:°|º|o)|num[ée]ro)\.?\s*:?\s*(?<n>[A-Z]{0,4}[/-]?\d[A-Z0-9/._-]{2,24})/i,
  /(?:n(?:°|º|o)|num[ée]ro|r[ée]f[ée]rence)\.?\s*(?:de\s+|du\s+)?(?:contrat|mission)\s*:?\s*(?<n>[A-Z]{0,4}[/-]?\d[A-Z0-9/._-]{2,24})/i,
];

/** Numéro de contrat ou de mission (« Contrat de mission n° 2026-00412 », « N° de contrat : M123456 »). */
export function contractNumberOf(text: string): string | null {
  for (const re of CONTRACT_NUMBER) {
    const n = re.exec(text)?.groups?.n;
    if (n) return n.replace(/[._-]+$/, "").toUpperCase();
  }
  return null;
}

/** Employeur (et entreprise utilisatrice) d'un bulletin. */
export function payslipFacts(text: string): PayslipFacts {
  const explicit = firstMatch(text, [/(?:employeur|raison sociale|entreprise de travail temporaire)\s*:\s*([^\n]+)/i]);
  let employerName = explicit;
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (!employerName) {
    // Raison sociale : la ligne juste au-dessus de la première adresse (« 430 RUE MONGE »).
    const i = lines.slice(0, 30).findIndex((l, j) => j > 0 && ADDRESS.test(l));
    const candidate = i > 0 ? lines[i - 1] : null;
    if (candidate && !HEADER_NOISE.test(candidate) && /[a-zA-Z]{3}/.test(candidate) && candidate.length <= 80) employerName = clean(candidate);
  }
  if (!employerName) {
    const head = lines.filter((l) => !HEADER_NOISE.test(l)).slice(0, 10);
    const byForm = head.find((l) => (LEGAL_FORM.test(l) || /int[ée]rim|travail temporaire/i.test(l)) && !/bulletin|p[ée]riode|salari[ée]/i.test(l));
    const byShape = head.find((l) => !/bulletin|salaire|p[ée]riode|paie|\d{2}[/.-]\d{2}/i.test(l) && /[a-zA-Z]{3}/.test(l) && l.length <= 80);
    employerName = clean(byForm ?? byShape ?? "");
  }
  const clientCompany = firstMatch(text, [/entreprise utilisatrice\s*:?\s*([^\n]+)/i, /\bclient\s*:\s*([^\n]+)/i, /mission (?:chez|aupr[eè]s de)\s+([^\n,]+)/i]);
  return { employerName, clientCompany, siren: detectSiren(text) };
}

/** Clé de regroupement d'un employeur : SIREN si connu, sinon nom normalisé sans forme juridique. */
export function employerKey(name: string | null, siren: string | null): string | null {
  if (siren) return `siren:${siren}`;
  if (!name) return null;
  const k = normalizeLabel(name)
    .replace(/\b(sas|sasu|sarl|eurl|sa|snc|sca|scop|selarl|societe|ste|groupe)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return k ? `nom:${k}` : null;
}

/**
 * Un PDF peut contenir plusieurs bulletins à la suite (export annuel d'une agence d'intérim).
 * Les pages sont regroupées par numéro de bulletin ; une page sans numéro suit la précédente.
 * Renvoie un seul groupe si le document ne contient qu'un bulletin.
 */
export function splitPayslipPages(pages: string[]): number[][] {
  const NUM = /bulletin de (?:paie|salaire)\s*(?:n(?:°|o|um[ée]ro)\.?)\s*:?\s*(\d[\d -]{2,}\d)/i;
  return groupPages(pages, (text) => NUM.exec(text)?.[1].replace(/\s+/g, " ") ?? null);
}

/**
 * Un PDF peut regrouper plusieurs contrats (toutes les missions d'intérim de l'année, avenants…).
 * Les pages sont regroupées par numéro de contrat ; une page sans numéro suit la précédente.
 * Sans numéro lisible nulle part, une page qui commence par un titre de contrat en ouvre un nouveau.
 */
export function splitContractPages(pages: string[]): number[][] {
  const keyed = groupPages(pages, contractNumberOf);
  if (keyed.length > 1 || pages.some((t) => contractNumberOf(t))) return keyed;
  const TITLE = /^\s*contrat (?:de mission|de travail|a duree (?:in)?determinee)/;
  return groupPages(pages, (text, i) => {
    const head = normalizeLabel(text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 4).join(" "));
    return TITLE.test(head) ? `titre:${i}` : null;
  });
}

function groupPages(pages: string[], keyOf: (text: string, i: number) => string | null): number[][] {
  const groups: { key: string | null; pages: number[] }[] = [];
  pages.forEach((text, i) => {
    const key = keyOf(text, i);
    const last = groups.at(-1);
    if (last && (key === null || key === last.key || last.key === null)) {
      last.pages.push(i);
      last.key ??= key;
    } else groups.push({ key, pages: [i] });
  });
  return groups.map((g) => g.pages);
}
