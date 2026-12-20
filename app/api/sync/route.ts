import { getCurrentUser } from "@/lib/server/dal";
import { applyOps } from "@/lib/server/entries";
import { rateLimit } from "@/lib/server/rate-limit";
import { isSameOrigin } from "@/lib/server/request";
import { syncPayload } from "@/lib/validation/entries";

/** Synchronisation des pointages (file hors ligne + saisie directe). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "origine refusée" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "non connecté" }, { status: 401 });
  if (!(await rateLimit(`sync:${user.id}`, 120, 60)).ok) return Response.json({ error: "trop de requêtes" }, { status: 429 });
  const body = syncPayload.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "requête invalide" }, { status: 400 });
  const results = await applyOps(user.id, body.data.ops);
  return Response.json({ results });
}
