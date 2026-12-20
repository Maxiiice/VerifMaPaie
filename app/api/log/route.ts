import { z } from "zod";
import { logError } from "@/lib/server/log";
import { rateLimit } from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/request";

const schema = z.object({
  message: z.string().max(1000),
  digest: z.string().max(64).optional(),
  path: z.string().max(300).optional(),
});

/** Collecte des erreurs côté client (boundary error.tsx). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return new Response(null, { status: 403 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`clientlog:${ip}`, 20, 600)).ok) return new Response(null, { status: 429 });
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new Response(null, { status: 400 });
  await logError({ level: "WARN", message: `[client] ${parsed.data.message}`, digest: parsed.data.digest, path: parsed.data.path });
  return new Response(null, { status: 204 });
}
