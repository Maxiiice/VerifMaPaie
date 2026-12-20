import { z } from "zod";

/**
 * Seuils d'alerte de durée du travail.
 * Ce ne sont pas des paramètres de paie : ce sont les limites de durée mentionnées dans le
 * cahier des charges (>10 h/jour, >48 h/semaine, <11 h de repos). Elles servent de valeurs
 * par défaut et restent réglables par l'utilisateur (User.alertSettings).
 */
export const alertSettingsSchema = z.object({
  maxDailyHours: z.number().min(1).max(24).default(10),
  maxWeeklyHours: z.number().min(1).max(168).default(48),
  minDailyRestHours: z.number().min(0).max(24).default(11),
});

export type AlertSettings = z.infer<typeof alertSettingsSchema>;

export function readAlertSettings(raw: unknown): AlertSettings {
  const parsed = alertSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : alertSettingsSchema.parse({});
}
