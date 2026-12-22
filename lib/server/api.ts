import "server-only";
import { z } from "zod";

/** Réponses de l'API mobile (/api/v1) : JSON, jamais mises en cache. */
export function ok(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Erreur lisible par l'application : code stable + message en français à afficher tel quel. */
export function fail(status: number, error: string, message: string, extra?: Record<string, unknown>) {
  return Response.json({ error, message, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export const unauthorized = () => fail(401, "auth", "Session expirée : reconnectez-vous.");

export function clientIpOf(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? "local";
}

export async function readJson<T extends z.ZodType>(req: Request, schema: T): Promise<{ ok: true; data: z.infer<T> } | { ok: false; res: Response }> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (parsed.success) return { ok: true, data: parsed.data };
  const fieldErrors = z.flattenError(parsed.error).fieldErrors;
  return { ok: false, res: fail(400, "invalid", "Vérifiez les champs signalés.", { fieldErrors }) };
}

export const deviceSchema = z
  .object({ name: z.string().trim().max(100).default("Application mobile"), platform: z.enum(["ios", "android", "web"]).default("ios") })
  .default({ name: "Application mobile", platform: "ios" });
