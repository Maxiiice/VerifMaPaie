import { PARAM_LABELS, TRACKED_RATE_KEYS, type ProfileParams } from "./profile-schema";

export type RateChange = { key: string; label: string; before: number | null; after: number | null };

const eq = (a: number | null | undefined, b: number | null | undefined) =>
  (a ?? null) === (b ?? null) || (a != null && b != null && Math.abs(a - b) < 1e-9);

/** Liste des taux qui changent entre deux versions de profil (alerte « taux modifié »). */
export function diffParams(before: ProfileParams, after: ProfileParams): RateChange[] {
  const out: RateChange[] = [];
  for (const k of TRACKED_RATE_KEYS) {
    if (!eq(before[k], after[k])) out.push({ key: k, label: PARAM_LABELS[k], before: before[k], after: after[k] });
  }
  const tiers = (p: ProfileParams) => new Map(p.overtimeTiers.map((t) => [t.fromHours, t.ratePercent]));
  const tb = tiers(before);
  for (const [from, rate] of tiers(after)) {
    if (tb.has(from) && !eq(tb.get(from), rate)) out.push({ key: `overtime:${from}`, label: `Majoration HS à partir de ${from} h`, before: tb.get(from) ?? null, after: rate });
  }
  const cb = new Map(before.contributions.map((c) => [c.label.toLowerCase(), c]));
  for (const c of after.contributions) {
    const prev = cb.get(c.label.toLowerCase());
    if (!prev) continue;
    if (!eq(prev.employeeRate, c.employeeRate)) out.push({ key: `contrib:${c.label}`, label: `${c.label} (part salariale)`, before: prev.employeeRate, after: c.employeeRate });
  }
  return out;
}
