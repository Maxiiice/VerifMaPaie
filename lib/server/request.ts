import "server-only";
import { headers } from "next/headers";

export async function clientIp(): Promise<string> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0]!.trim();
  return h.get("x-real-ip") ?? "local";
}

/**
 * Protection CSRF des Route Handlers qui modifient des données :
 * l'en-tête Origin doit correspondre à l'hôte servi. (Les Server Actions ont déjà ce contrôle.)
 */
export function isSameOrigin(req: Request): boolean {
  // Application mobile authentifiée par jeton : aucun cookie envoyé, donc pas de CSRF possible
  if (/^Bearer\s+vmp_/.test(req.headers.get("authorization") ?? "") && !req.headers.get("cookie")?.includes("authjs.session-token")) return true;
  const origin = req.headers.get("origin");
  if (!origin) return req.method === "GET" || req.method === "HEAD";
  try {
    const o = new URL(origin);
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    return o.host === host;
  } catch {
    return false;
  }
}
