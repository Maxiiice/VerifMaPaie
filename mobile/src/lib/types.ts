/** Formes JSON de l'API /api/v1 (voir lib/server/api-views.ts côté serveur). */

export type EntryKind = 'NORMAL' | 'NIGHT' | 'SUNDAY' | 'HOLIDAY' | 'ON_CALL';
export type ContractType = 'INTERIM' | 'CDI' | 'CDD' | 'TEMPS_PARTIEL' | 'SAISONNIER' | 'APPRENTI';

export type User = { id: string; email: string; name: string | null; role: string; isDemo?: boolean; onboarded?: boolean; identities?: string[] };

export type Mission = { id: string; label: string; clientCompany: string | null; startDate: string | null; endDate: string | null };

export type Contract = {
  id: string;
  type: ContractType;
  label: string;
  employerName: string;
  clientCompany: string | null;
  startDate: string | null;
  endDate: string | null;
  weeklyHours: number | null;
  status: 'PLANNED' | 'ACTIVE' | 'ENDED';
  color: string | null;
  missions: Mission[];
};

export type Break = { start: string; end: string };

export type Entry = {
  id: string;
  clientId: string;
  contractId: string;
  missionId: string | null;
  missionLabel: string | null;
  start: string;
  end: string | null;
  breakMinutes: number;
  breaks: Break[];
  kind: EntryKind;
  note: string | null;
  source: 'TIMER' | 'MANUAL';
};

export type Me = { user: User; today: string; contracts: Contract[]; running: Entry | null; todayEntries: Entry[] };

export type Tier = { index: number; label: string; ratePercent: number | null; minutes: number };

export type Counters = {
  workedMinutes: number;
  normalMinutes: number;
  overtime: Tier[];
  complementary: Tier[];
  nightMinutes: number;
  sundayMinutes: number;
  holidayMinutes: number;
  onCallMinutes: number;
  daysWorked: number;
  overtimeUnconfigured: boolean;
  nightUnconfigured?: boolean;
};

export type Expected = {
  gross: number;
  grossPartial: boolean;
  netBeforeTax: number | null;
  netPaid: number | null;
  hoursPaid: number;
  unconfigured: string[];
};

export type Month = {
  month: string;
  from: string;
  to: string;
  entries: Entry[];
  contracts: { contract: Contract; counters: Counters; days: Record<string, number>; expected: Expected | null }[];
  alerts: { kind: string; date: string; message: string; minutes: number }[];
};

export type FindingStatus = 'OK' | 'MISMATCH' | 'MISSING' | 'UNCONFIGURED';

export type PayslipSummary = {
  id: string;
  month: string;
  status: string;
  contract: { id: string; label: string } | null;
  gross: number | null;
  netPaid: number | null;
  score: number | null;
  summary: string | null;
  issues: number | null;
  createdAt: string;
};

export type Finding = {
  code: string;
  group: 'EXPECTED' | 'ARITHMETIC' | 'TOTALS' | 'HOURS' | 'RATE_CHANGE';
  status: FindingStatus;
  label: string;
  expected: number | null;
  actual: number | null;
  explanation: string | null;
};

export type PayslipDetail = {
  id: string;
  month: string;
  fileName: string | null;
  status: string;
  parseError: string | null;
  reviewed: boolean;
  contract: { id: string; label: string; employerName: string } | null;
  totals: { gross: number | null; netBeforeTax: number | null; withholding: number | null; netPaid: number | null; hoursPaid: number | null };
  lines: { label: string; code: string | null; codeLabel: string | null; base: number | null; rate: number | null; amount: number | null; employerAmount: number | null }[];
  check: { score: number | null; summary: string | null; createdAt: string; findings: Finding[] } | null;
};
