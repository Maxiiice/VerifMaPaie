import { CLIENT_HEADER, nativeClientOf } from "@/lib/client-platform";
import { appConfig } from "@/lib/server/mobile-app";
import { rateLimit } from "@/lib/server/rate-limit";

/**
 * Configuration publique de l'application mobile : version minimale, maintenance, flags, annonces.
 * Reste joignable pendant la maintenance (l'application doit pouvoir l'afficher).
 */
export async function GET(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`appconfig:${ip}`, 120, 600)).ok) return Response.json({ error: "rate_limited" }, { status: 429 });
  const body = await appConfig(nativeClientOf(req.headers.get(CLIENT_HEADER), req.headers.get("user-agent")));
  return Response.json(body, { headers: { "Cache-Control": "no-store", "Access-Control-Allow-Origin": "*" } });
}
