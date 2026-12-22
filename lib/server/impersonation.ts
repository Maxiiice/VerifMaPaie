import "server-only";
import { cookies } from "next/headers";
import { decryptString, encryptString } from "@/lib/crypto";
import { env } from "@/lib/env";

/**
 * « Se connecter en tant que » : un administrateur agit dans l'espace d'un utilisateur.
 * La session reste celle de l'administrateur ; un cookie chiffré (AES-GCM, httpOnly) désigne le
 * compte incarné. Il n'est lu que si la session réelle est un SUPER_ADMIN et qu'il lui appartient.
 */
export const IMPERSONATION_COOKIE = "vmp_as";
export const IMPERSONATION_MINUTES = 60;

type Payload = { a: string; t: string; exp: number };

export async function readImpersonation(adminId: string): Promise<string | null> {
  const raw = (await cookies()).get(IMPERSONATION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const p = JSON.parse(decryptString(raw)) as Payload;
    if (p.a !== adminId || typeof p.t !== "string" || p.exp < Date.now()) return null;
    return p.t;
  } catch {
    return null;
  }
}

export async function startImpersonation(adminId: string, targetId: string) {
  const payload: Payload = { a: adminId, t: targetId, exp: Date.now() + IMPERSONATION_MINUTES * 60_000 };
  (await cookies()).set(IMPERSONATION_COOKIE, encryptString(JSON.stringify(payload)), {
    httpOnly: true,
    sameSite: "lax",
    secure: env().APP_URL.startsWith("https://"),
    path: "/",
    maxAge: IMPERSONATION_MINUTES * 60,
  });
}

export async function stopImpersonation() {
  (await cookies()).delete(IMPERSONATION_COOKIE);
}
