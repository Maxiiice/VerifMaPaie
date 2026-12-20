import "server-only";
import { generateSecret, generateURI, verify } from "otplib";
import { decryptString, encryptString } from "@/lib/crypto";

export const TOTP_ISSUER = "VérifMaPaie Admin";

export function newTotpSecret(): string {
  return generateSecret();
}

export function totpUri(email: string, secret: string): string {
  return generateURI({ issuer: TOTP_ISSUER, label: email, secret });
}

export async function verifyTotp(secretEnc: string | null, token: string | undefined): Promise<boolean> {
  if (!secretEnc || !token || !/^\d{6}$/.test(token)) return false;
  try {
    const secret = decryptString(secretEnc);
    const res = await verify({ secret, token, epochTolerance: 30 });
    return res.valid;
  } catch {
    return false;
  }
}

export function sealTotpSecret(secret: string): string {
  return encryptString(secret);
}
