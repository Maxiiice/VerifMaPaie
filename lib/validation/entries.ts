import { z } from "zod";

export const ENTRY_KINDS = ["NORMAL", "NIGHT", "SUNDAY", "HOLIDAY", "ON_CALL"] as const;
const MAX_ENTRY_MS = 24 * 3600_000;

export const upsertEntryOp = z
  .object({
    type: z.literal("upsertEntry"),
    clientId: z.string().min(8).max(64),
    contractId: z.string().min(1).max(40),
    missionId: z.string().max(40).nullish(),
    start: z.iso.datetime({ offset: true }),
    end: z.iso.datetime({ offset: true }).nullable(),
    breakMinutes: z.number().int().min(0).max(720).default(0),
    /** Pauses avec leurs heures (comprises dans breakMinutes) ; absent = inchangé */
    breaks: z.array(z.object({ start: z.iso.datetime({ offset: true }), end: z.iso.datetime({ offset: true }) })).max(12).optional(),
    kind: z.enum(ENTRY_KINDS).default("NORMAL"),
    note: z.string().trim().max(500).nullish(),
    source: z.enum(["TIMER", "MANUAL"]).default("MANUAL"),
  })
  .superRefine((op, ctx) => {
    const start = Date.parse(op.start);
    if (start > Date.now() + 36 * 3600_000) ctx.addIssue({ code: "custom", path: ["start"], message: "Début trop loin dans le futur" });
    if (op.end) {
      const end = Date.parse(op.end);
      if (end <= start) ctx.addIssue({ code: "custom", path: ["end"], message: "La fin doit être après le début" });
      else if (end - start > MAX_ENTRY_MS) ctx.addIssue({ code: "custom", path: ["end"], message: "Un pointage ne peut pas dépasser 24 h" });
      else if (op.breakMinutes * 60_000 >= end - start) ctx.addIssue({ code: "custom", path: ["breakMinutes"], message: "La pause dépasse la durée" });
    }
    let timed = 0;
    let last = start;
    for (const b of [...(op.breaks ?? [])].sort((x, y) => x.start.localeCompare(y.start))) {
      const bs = Date.parse(b.start);
      const be = Date.parse(b.end);
      if (be <= bs || bs < last || (op.end && be > Date.parse(op.end))) {
        ctx.addIssue({ code: "custom", path: ["breaks"], message: "Pause en dehors du poste ou qui en chevauche une autre" });
        return;
      }
      timed += (be - bs) / 60_000;
      last = be;
    }
    if (timed > op.breakMinutes + 1) ctx.addIssue({ code: "custom", path: ["breakMinutes"], message: "La durée totale de pause est inférieure aux pauses saisies" });
  });

export const deleteEntryOp = z.object({ type: z.literal("deleteEntry"), clientId: z.string().min(8).max(64) });

export const syncOp = z.union([upsertEntryOp, deleteEntryOp]);
export const syncPayload = z.object({ ops: z.array(z.unknown()).min(1).max(200) });

export type UpsertEntryOp = z.infer<typeof upsertEntryOp>;
export type SyncOp = z.infer<typeof syncOp>;

export const hhmmSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure au format HH:MM");
export const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date invalide");

export const templateSchema = z.object({
  name: z.string().trim().min(1, "Nom requis").max(80),
  contractId: z.string().min(1, "Choisissez un contrat"),
  weekdays: z.array(z.coerce.number().int().min(1).max(7)).min(1, "Choisissez au moins un jour"),
  startTime: hhmmSchema,
  endTime: hhmmSchema,
  breakMinutes: z.coerce.number().int().min(0).max(720).default(0),
  kind: z.enum(ENTRY_KINDS).default("NORMAL"),
});

export const expenseSchema = z.object({
  contractId: z.string().min(1, "Choisissez un contrat"),
  date: dateKeySchema,
  kind: z.enum(["MEAL", "KM", "OTHER"]),
  quantity: z.coerce.number().min(0.01, "Quantité requise").max(10000),
  amount: z.coerce.number().min(0).max(100000).optional(),
  note: z.string().trim().max(300).optional(),
});

export const contractSchema = z
  .object({
    type: z.enum(["INTERIM", "CDI", "CDD", "TEMPS_PARTIEL", "SAISONNIER", "APPRENTI"]),
    label: z.string().trim().min(1, "Donnez un nom au contrat").max(120),
    employerName: z.string().trim().min(1, "Employeur ou agence requis").max(160),
    clientCompany: z.string().trim().max(160).optional(),
    startDate: dateKeySchema,
    endDate: dateKeySchema.optional().or(z.literal("").transform(() => undefined)),
    weeklyHours: z.coerce.number().min(1, "Durée hebdomadaire requise").max(60),
    holidayRegion: z.enum(["STANDARD", "ALSACE_MOSELLE"]).default("STANDARD"),
  })
  .refine((c) => !c.endDate || c.endDate >= c.startDate, { path: ["endDate"], message: "La fin précède le début" });

export const missionSchema = z.object({
  contractId: z.string().min(1),
  label: z.string().trim().min(1, "Nom de mission requis").max(160),
  clientCompany: z.string().trim().max(160).optional(),
  location: z.string().trim().max(200).optional(),
  startDate: dateKeySchema,
  endDate: dateKeySchema.optional().or(z.literal("").transform(() => undefined)),
});
