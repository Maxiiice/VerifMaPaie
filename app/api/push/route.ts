import { z } from "zod";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/server/dal";
import { isSameOrigin } from "@/lib/server/request";

const subscription = z.object({
  endpoint: z.url().max(512),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(4).max(100) }),
});

/** Abonnement Web Push de l'appareil courant (rappels de pointage). */
export async function POST(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "origine" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });
  const parsed = subscription.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalide" }, { status: 400 });
  const { endpoint, keys } = parsed.data;
  if (!endpoint.startsWith("https://")) return Response.json({ error: "invalide" }, { status: 400 });
  await db.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, p256dh: keys.p256dh, auth: keys.auth, userId: user.id },
    update: { p256dh: keys.p256dh, auth: keys.auth, userId: user.id },
  });
  return Response.json({ ok: true });
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) return Response.json({ error: "origine" }, { status: 403 });
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "auth" }, { status: 401 });
  const parsed = z.object({ endpoint: z.string().max(512) }).safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalide" }, { status: 400 });
  await db.pushSubscription.deleteMany({ where: { endpoint: parsed.data.endpoint, userId: user.id } });
  return Response.json({ ok: true });
}
