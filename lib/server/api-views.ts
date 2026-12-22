import "server-only";
import type { Contract, Mission, TimeEntry } from "@/lib/generated/prisma/client";
import { readBreaks } from "@/lib/time/breaks";

/** Formes JSON de l'API mobile : dates en ISO, montants en nombres, rien d'interne (clés de fichiers, texte chiffré). */
export const num = (d: { toString(): string } | null | undefined) => (d == null ? null : Number(d.toString()));
const day = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export function contractView(c: Contract & { missions?: Mission[] }) {
  return {
    id: c.id,
    type: c.type,
    label: c.label,
    employerName: c.employerName,
    clientCompany: c.clientCompany,
    startDate: day(c.startDate),
    endDate: day(c.endDate),
    weeklyHours: num(c.weeklyHours),
    status: c.status,
    color: c.color,
    missions: (c.missions ?? []).map((m) => ({ id: m.id, label: m.label, clientCompany: m.clientCompany, startDate: day(m.startDate), endDate: day(m.endDate) })),
  };
}

export function entryView(e: TimeEntry & { mission?: { label: string } | null }) {
  return {
    id: e.id,
    clientId: e.clientId,
    contractId: e.contractId,
    missionId: e.missionId,
    missionLabel: e.mission?.label ?? null,
    start: e.start.toISOString(),
    end: e.end?.toISOString() ?? null,
    breakMinutes: e.breakMinutes,
    breaks: (readBreaks(e.breaks) ?? []).map((b) => ({ start: b.start.toISOString(), end: b.end.toISOString() })),
    kind: e.kind,
    note: e.note,
    source: e.source,
  };
}
