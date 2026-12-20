import { z } from "zod";
import { PAYSLIP_CODE_KEYS } from "@/lib/payslip/codes";

const amount = z.number().finite().min(-10_000_000).max(10_000_000).nullable();

export const correctionLineSchema = z.object({
  rawLabel: z.string().trim().min(1, "Libellé requis").max(255),
  code: z.enum(PAYSLIP_CODE_KEYS as [string, ...string[]]).nullable(),
  base: amount,
  rate: amount,
  amount,
  employerRate: amount,
  employerAmount: amount,
});

export const correctionSchema = z.object({
  id: z.string().min(1).max(40),
  contractId: z.string().max(40).nullable(),
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mois invalide"),
  totals: z.object({ gross: amount, netBeforeTax: amount, withholding: amount, netPaid: amount, hoursPaid: amount }),
  lines: z.array(correctionLineSchema).max(200),
});

export type CorrectionInput = z.infer<typeof correctionSchema>;

export const toleranceSchema = z.object({
  id: z.string().min(1).max(40),
  tolerance: z.coerce.number().min(0, "La tolérance ne peut pas être négative").max(100, "100 € maximum"),
});

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
