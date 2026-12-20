/**
 * Compteurs de congés payés et RTT — fonctions pures.
 * Acquisition : jours par mois saisis dans le profil de paie (aucune valeur par défaut), comptés pour
 * chaque mois civil terminé du contrat. Les prises et ajustements sont saisis par l'utilisateur.
 */

export type LeaveMonth = { key: string; cpPerMonth: number | null; rttPerMonth: number | null };
export type LeaveMove = { kind: "CP" | "RTT"; days: number };
export type LeaveBalance = { acquired: number; adjustments: number; taken: number; balance: number; configured: boolean };

const r2 = (n: number) => Math.round(n * 100) / 100;

export function leaveBalances(months: LeaveMonth[], moves: LeaveMove[]): Record<"CP" | "RTT", LeaveBalance> {
  const one = (kind: "CP" | "RTT"): LeaveBalance => {
    const pick = (m: LeaveMonth) => (kind === "CP" ? m.cpPerMonth : m.rttPerMonth);
    const acquired = r2(months.reduce((s, m) => s + (pick(m) ?? 0), 0));
    const own = moves.filter((m) => m.kind === kind);
    const adjustments = r2(own.filter((m) => m.days > 0).reduce((s, m) => s + m.days, 0));
    const taken = r2(-own.filter((m) => m.days < 0).reduce((s, m) => s + m.days, 0));
    return { acquired, adjustments, taken, balance: r2(acquired + adjustments - taken), configured: months.some((m) => pick(m) != null) };
  };
  return { CP: one("CP"), RTT: one("RTT") };
}

/** Mois civils terminés entre deux dates (« AAAA-MM »), bornés à `today`. */
export function completedMonths(startKey: string, endKey: string | null, todayKey: string): string[] {
  const out: string[] = [];
  let [y, m] = startKey.slice(0, 7).split("-").map(Number);
  const last = (endKey && endKey < todayKey ? endKey : todayKey).slice(0, 7);
  const endIsComplete = !!endKey && endKey < todayKey;
  for (;;) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    if (key > last || (key === last && !endIsComplete)) break;
    out.push(key);
    m++;
    if (m === 13) {
      m = 1;
      y++;
    }
  }
  return out;
}
