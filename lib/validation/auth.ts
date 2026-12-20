import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Adresse e-mail invalide").max(191);
export const passwordSchema = z
  .string()
  .min(10, "10 caractères minimum")
  .max(200)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Mélangez lettres et chiffres");

export const registerSchema = z.object({
  name: z.string().trim().max(120).optional().or(z.literal("")),
  email: emailSchema,
  password: passwordSchema,
  consent: z.literal("on", { error: "Merci d'accepter la politique de confidentialité" }),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Mot de passe requis").max(200),
  totp: z.string().trim().optional(),
  next: z.string().optional(),
});

export type FormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  message?: string;
};

export function safeNext(next: string | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return fallback;
  return next;
}
