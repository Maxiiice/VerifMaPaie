import { ok } from "@/lib/server/api";
import { revokeApiToken } from "@/lib/server/api-token";

/** Déconnexion : le jeton de cet appareil est supprimé. */
export async function POST(req: Request) {
  await revokeApiToken(req.headers.get("authorization"));
  return ok({ ok: true });
}
