import { z } from "zod";
import { db } from "@/lib/db";
import { CLIENT_HEADER, nativeClientOf, parseClientHeader } from "@/lib/client-platform";
import { getCurrentUser } from "@/lib/server/dal";
import { isSameOrigin } from "@/lib/server/request";

const body = z.object({
  platform: z.enum(["ios", "android"]),
  // APNs : 64 caractères hexadécimaux ; FCM : ~150 à 200 caractères
  token: z.string().min(32).max(255).regex(/^[\w:.-]+$/),
});

/** Jeton de notification de l'application mobile pour le compte connecté (rappels de pointage). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "origine" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalide" }, { status: 400 });
  const { platform, token } = parsed.data;
  const appVersion = parseClientHeader(nativeClientOf(req.headers.get(CLIENT_HEADER), req.headers.get("user-agent")))?.version ?? null;
  // Un appareil passé à un autre compte : le jeton suit le compte connecté
  await db.nativePushToken.upsert({
    where: { token },
    create: { token, platform, appVersion, userId: user.id },
    update: { platform, appVersion, userId: user.id },
  });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "origine" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });
  const parsed = z.object({ token: z.string().max(255) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalide" }, { status: 400 });
  await db.nativePushToken.deleteMany({ where: { token: parsed.data.token, userId: user.id } });
  return Response.json({ ok: true });
}
