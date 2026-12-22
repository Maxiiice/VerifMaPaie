import type { FindingStatus } from '@/lib/types';

export type Tone = 'ok' | 'gap' | 'missing' | 'unset';

/** Couleur d'état d'un bulletin : jamais seule, toujours accompagnée d'un libellé. */
export function scoreTone(score: number | null, issues: number | null): Tone {
  if (score == null) return 'unset';
  if (issues && issues > 0) return score >= 80 ? 'missing' : 'gap';
  return 'ok';
}

export function statusLabel(p: { status: string; score: number | null; issues?: number | null }): string {
  if (p.status === 'FAILED') return 'Lecture impossible';
  if (p.status === 'PENDING') return 'En cours de lecture';
  if (p.score == null) return 'À vérifier';
  if (p.issues) return `${p.issues} écart${p.issues > 1 ? 's' : ''} · ${p.score} %`;
  return `Conforme · ${p.score} %`;
}

export const FINDING: Record<FindingStatus, { label: string; tone: Tone }> = {
  MISMATCH: { label: 'Écart', tone: 'gap' },
  MISSING: { label: 'Manquant', tone: 'missing' },
  UNCONFIGURED: { label: 'Non paramétré', tone: 'unset' },
  OK: { label: 'Conforme', tone: 'ok' },
};

/** Valeur d'un contrôle : heures, taux ou montant selon le code (comme sur le site). */
export function findingValue(code: string, v: number | null, money: (n: number) => string, decimal: (n: number, d?: number) => string): string {
  if (v == null) return '—';
  if (code === 'HOURS') return `${decimal(v)} h`;
  if (code.startsWith('RATE_CHANGE:')) return decimal(v, 4);
  return money(v);
}
