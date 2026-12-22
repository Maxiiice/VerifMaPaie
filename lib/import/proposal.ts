import { diffParams } from "@/lib/payroll/diff";
import { emptyProfileParams, type ProfileParams } from "@/lib/payroll/profile-schema";
import type { CheckLine } from "@/lib/payslip/check";
import { labelSimilarity } from "@/lib/payslip/check";
import type { PayslipTotals } from "@/lib/payslip/parse";
import { linesToProfile } from "@/lib/payslip/to-profile";
import { CONTRACT_LABELS } from "@/lib/site";
import { employerKey, type ContractGuess, type ContractType, type PayslipFacts } from "./documents";

/**
 * Proposition d'import initial — fonction pure : à partir des bulletins (lignes lues) et des contrats
 * déposés, on propose des contrats et, pour chacun, des versions de profil de paie datées. Une nouvelle
 * version n'est créée que quand un taux suivi change d'un bulletin à l'autre. Rien n'est enregistré
 * avant validation du récapitulatif.
 */

export type ImportPayslip = {
  payslipId: string;
  fileName: string;
  /** "AAAA-MM" */
  period: string;
  uploadedAt: string;
  facts: PayslipFacts;
  lines: CheckLine[];
  totals: PayslipTotals;
};
export type ImportContractDoc = { docId: string; fileName: string; guess: ContractGuess };

export type ProposedVersion = { effectiveFrom: string; sourcePayslipId: string; params: ProfileParams; changes: string[] };
/** Mission d'intérim lue dans un contrat de mission (une par contrat de mission). */
export type ProposedMission = { label: string; clientCompany: string | null; startDate: string; endDate: string | null; contractNumber: string | null };
export type ProposedContract = {
  key: string;
  label: string;
  type: ContractType;
  employerName: string;
  clientCompany: string | null;
  startDate: string;
  endDate: string | null;
  weeklyHours: number;
  /** Durée hebdomadaire déduite des heures payées ou laissée à 35 h : à vérifier. */
  weeklyHoursGuessed: boolean;
  sources: string[];
  payslipIds: string[];
  versions: ProposedVersion[];
  missions: ProposedMission[];
};
export type Proposal = { contracts: ProposedContract[]; duplicates: { payslipId: string; fileName: string; period: string }[] };

type Group = { key: string; names: string[]; docs: ImportContractDoc[]; payslips: ImportPayslip[] };

const lastDay = (period: string) => {
  const [y, m] = period.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

function inferType(g: Group): ContractType {
  const fromDoc = g.docs.map((d) => d.guess.type).find(Boolean);
  if (fromDoc) return fromDoc;
  const codes = new Set(g.payslips.flatMap((p) => p.lines.map((l) => l.code)));
  if (codes.has("IFM")) return "INTERIM";
  if (codes.has("PRECARITY")) return "CDD";
  if (g.payslips.some((p) => p.lines.some((l) => /apprenti/i.test(l.rawLabel)))) return "APPRENTI";
  return "CDI";
}

/**
 * Durée hebdomadaire : celle du contrat ; en intérim, 35 h (les missions changent chaque semaine) ;
 * sinon heures de base payées du bulletin le plus récent, toutes lignes confondues (÷ 52/12).
 */
function weeklyHoursOf(g: Group, payslips: ImportPayslip[], type: ContractType): { hours: number; guessed: boolean } {
  const fromDoc = g.docs.map((d) => d.guess.weeklyHours).find((h) => h != null);
  if (fromDoc != null) return { hours: fromDoc, guessed: false };
  if (type === "INTERIM") return { hours: 35, guessed: true };
  for (const p of [...payslips].reverse()) {
    const baseLines = p.lines.filter((l) => (l.code === "BASE_SALARY" || l.code === "BASE_HOURS") && l.base != null);
    const base = baseLines.length ? baseLines.reduce((t, l) => t + Math.abs(l.base!), 0) : p.totals.hoursPaid;
    if (base != null && Math.abs(base) >= 20) {
      const weekly = Math.round((Math.abs(base) / (52 / 12)) * 2) / 2;
      if (weekly >= 1 && weekly <= 60) return { hours: weekly, guessed: true };
    }
  }
  return { hours: 35, guessed: true };
}

function groupDocuments(contracts: ImportContractDoc[], payslips: ImportPayslip[]): Group[] {
  const groups: Group[] = [];
  const find = (key: string | null, name: string | null) =>
    (key ? groups.find((g) => g.key === key) : undefined) ??
    (name ? groups.find((g) => g.names.some((n) => labelSimilarity(n, name) >= 0.5)) : undefined);
  const add = (key: string | null, name: string | null, fallbackKey: string) => {
    const existing = find(key, name);
    if (existing) {
      if (name && !existing.names.includes(name)) existing.names.push(name);
      return existing;
    }
    const g: Group = { key: key ?? fallbackKey, names: name ? [name] : [], docs: [], payslips: [] };
    groups.push(g);
    return g;
  };
  for (const p of payslips) add(employerKey(p.facts.employerName, p.facts.siren), p.facts.employerName, "inconnu").payslips.push(p);
  for (const d of contracts) add(employerKey(d.guess.employerName, d.guess.siren), d.guess.employerName, `doc:${d.docId}`).docs.push(d);

  // Bulletins dont l'employeur n'a pas été lu : rattachés au seul autre employeur s'il n'y en a qu'un.
  const unknown = groups.find((g) => g.key === "inconnu");
  const others = groups.filter((g) => g !== unknown);
  if (unknown && others.length === 1) {
    others[0].payslips.push(...unknown.payslips);
    groups.splice(groups.indexOf(unknown), 1);
  }
  return groups;
}

/** Une mission par contrat de mission daté ; un même numéro (avenant, renouvellement) prolonge la mission. */
function missionsOf(docs: ImportContractDoc[]): ProposedMission[] {
  const out: ProposedMission[] = [];
  for (const d of [...docs].sort((a, b) => (a.guess.startDate ?? "").localeCompare(b.guess.startDate ?? ""))) {
    const g = d.guess;
    if (!g.startDate) continue;
    const same = out.find((m) => (g.contractNumber && m.contractNumber === g.contractNumber) || (m.startDate === g.startDate && m.clientCompany === g.clientCompany));
    if (same) {
      if (g.endDate && (!same.endDate || g.endDate > same.endDate)) same.endDate = g.endDate;
      same.clientCompany ??= g.clientCompany;
      continue;
    }
    const label = g.clientCompany ? `Mission chez ${g.clientCompany}` : g.contractNumber ? `Mission n° ${g.contractNumber}` : `Mission du ${g.startDate.split("-").reverse().join("/")}`;
    out.push({ label: label.slice(0, 160), clientCompany: g.clientCompany?.slice(0, 160) ?? null, startDate: g.startDate, endDate: g.endDate, contractNumber: g.contractNumber ?? null });
  }
  return out;
}

export function buildProposal(input: { contracts: ImportContractDoc[]; payslips: ImportPayslip[] }): Proposal {
  const duplicates: Proposal["duplicates"] = [];
  const contracts: ProposedContract[] = [];

  for (const g of groupDocuments(input.contracts, input.payslips)) {
    // Un bulletin par mois : en cas de doublon, on garde le dernier déposé.
    const byPeriod = new Map<string, ImportPayslip>();
    for (const p of [...g.payslips].sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt))) {
      const prev = byPeriod.get(p.period);
      if (prev) duplicates.push({ payslipId: prev.payslipId, fileName: prev.fileName, period: prev.period });
      byPeriod.set(p.period, p);
    }
    const payslips = [...byPeriod.values()].sort((a, b) => a.period.localeCompare(b.period));

    // Contrat le plus récent : taux et durée ; plusieurs contrats (missions, renouvellements) : du premier début à la dernière fin.
    const doc = [...g.docs].sort((a, b) => (b.guess.startDate ?? "").localeCompare(a.guess.startDate ?? ""))[0]?.guess;
    const type = inferType(g);
    const missions = type === "INTERIM" ? missionsOf(g.docs) : [];
    const clients = new Set(missions.map((m) => m.clientCompany).filter(Boolean));
    const employerName = (doc?.employerName ?? g.names[0] ?? "Employeur à préciser").slice(0, 160);
    const clientCompany = clients.size > 1 ? null : (doc?.clientCompany ?? [...payslips].reverse().find((p) => p.facts.clientCompany)?.facts.clientCompany ?? null);
    const firstPeriod = payslips[0]?.period;
    const starts = g.docs.map((d) => d.guess.startDate).filter((x): x is string => !!x).sort();
    const ends = g.docs.map((d) => d.guess.endDate).filter((x): x is string => !!x).sort();
    const openEnded = g.docs.some((d) => d.guess.startDate && !d.guess.endDate && d.guess.type !== "INTERIM");
    const startDate = starts[0] ?? (firstPeriod ? `${firstPeriod}-01` : new Date().toISOString().slice(0, 10));
    const endDate = openEnded ? null : (ends.at(-1) ?? null);
    const wh = weeklyHoursOf(g, payslips, type);

    // Versions de profil : on part des taux du contrat, puis chaque bulletin met à jour ce qu'il montre.
    let current: ProfileParams = emptyProfileParams();
    if (doc?.monthlySalary != null) current.monthlySalary = doc.monthlySalary;
    else if (doc?.hourlyRate != null) current.hourlyRate = doc.hourlyRate;
    const versions: ProposedVersion[] = [];
    for (const p of payslips) {
      if (!p.lines.length) continue;
      const next = linesToProfile(p.lines, p.totals, current);
      const changes = diffParams(current, next).map((c) => c.label);
      const last = versions.at(-1);
      if (!last || changes.length) versions.push({ effectiveFrom: `${p.period}-01`, sourcePayslipId: p.payslipId, params: next, changes: last ? changes : [] });
      else last.params = next; // mêmes taux : la version en cours récupère les cotisations ou primes nouvellement lues
      current = next;
    }

    contracts.push({
      key: g.key,
      label: `${CONTRACT_LABELS[type]} — ${clientCompany ?? employerName}`.slice(0, 120),
      type,
      employerName,
      clientCompany,
      // Bulletins antérieurs au mois de début lu : le contrat commence au plus tard au premier bulletin.
      startDate: firstPeriod && firstPeriod < startDate.slice(0, 7) ? `${firstPeriod}-01` : startDate,
      // Fin lue dans le contrat, repoussée si des bulletins plus récents existent (renouvellement).
      endDate: endDate && payslips.length && lastDay(payslips.at(-1)!.period) > endDate ? lastDay(payslips.at(-1)!.period) : endDate,
      weeklyHours: wh.hours,
      weeklyHoursGuessed: wh.guessed,
      sources: [...g.docs.map((d) => d.fileName), ...payslips.map((p) => p.fileName)],
      payslipIds: payslips.map((p) => p.payslipId),
      versions,
      missions,
    });
  }
  contracts.sort((a, b) => a.startDate.localeCompare(b.startDate));
  return { contracts, duplicates };
}
