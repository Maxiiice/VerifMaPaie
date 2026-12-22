"use client";

import { useActionState, useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { setReminderTimeAction } from "@/app/(app)/app/rappels/actions";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { nativePlatform } from "@/lib/native/platform";
import { disableNativePush, enableNativePush, nativePushState } from "@/lib/native/push";
import type { FormState } from "@/lib/validation/auth";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const TIMES = Array.from({ length: 4 * 24 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`);

function keyBytes(b64: string) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type DeviceState = "unsupported" | "unconfigured" | "denied" | "off" | "on" | "loading";

export function ReminderSettings({ reminderTime }: { reminderTime: string | null }) {
  const [state, action] = useActionState<FormState, FormData>(setReminderTimeAction, {});
  const [device, setDevice] = useState<DeviceState>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      // Application iOS / Android : notifications natives (APNs / FCM) au lieu du Web Push
      const platform = nativePlatform();
      if (platform) {
        const config = (await fetch("/api/app/config", { cache: "no-store" }).then((r) => r.json())) as { nativePush?: Record<string, boolean> };
        if (!config.nativePush?.[platform]) return setDevice("unconfigured");
        return setDevice(await nativePushState());
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setDevice("unsupported");
      if (!KEY) return setDevice("unconfigured");
      if (Notification.permission === "denied") return setDevice("denied");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setDevice(sub ? "on" : "off");
    })().catch(() => setDevice("unsupported"));
  }, []);

  async function enable() {
    setError(null);
    if (nativePlatform()) {
      try {
        setDevice(await enableNativePush());
      } catch {
        setError("Impossible d'activer les notifications sur cet appareil.");
      }
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") return setDevice(perm === "denied" ? "denied" : "off");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) });
      const res = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!res.ok) throw new Error();
      setDevice("on");
    } catch {
      setError("Impossible d'activer les notifications sur cet appareil.");
    }
  }

  async function disable() {
    if (nativePlatform()) return setDevice(await disableNativePush());
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await fetch("/api/push", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setDevice("off");
  }

  const deviceText: Record<DeviceState, string> = {
    loading: "Vérification…",
    unsupported: "Ce navigateur ne gère pas les notifications. Sur iPhone, ajoutez d'abord l'application à l'écran d'accueil.",
    unconfigured: "Les notifications ne sont pas configurées sur ce serveur.",
    denied: nativePlatform()
      ? "Les notifications sont bloquées pour VérifMaPaie dans les réglages du téléphone."
      : "Les notifications sont bloquées pour ce site dans les réglages du navigateur.",
    off: "Notifications désactivées sur cet appareil.",
    on: "Notifications activées sur cet appareil.",
  };

  return (
    <div className="grid gap-6">
      <section className="rounded-3xl border bg-card p-5 shadow-card sm:p-6" aria-labelledby="device-title">
        <h2 id="device-title" className="text-lg font-semibold">
          Cet appareil
        </h2>
        <p className="mt-1 text-sm text-muted-foreground" role="status">
          {deviceText[device]}
        </p>
        {error && <FormAlert>{error}</FormAlert>}
        <div className="mt-4">
          {device === "off" && (
            <Button onClick={enable} variant="marker">
              <Bell aria-hidden /> Activer les notifications
            </Button>
          )}
          {device === "on" && (
            <Button onClick={disable} variant="outline">
              <BellOff aria-hidden /> Désactiver sur cet appareil
            </Button>
          )}
        </div>
      </section>
      <form action={action} className="grid gap-4 rounded-3xl border bg-card p-5 shadow-card sm:p-6">
        <h2 className="text-lg font-semibold">Rappel quotidien</h2>
        <p className="text-sm text-muted-foreground">Si vous n&apos;avez rien pointé à cette heure-là, une notification vous le rappelle.</p>
        <FormAlert>{state.error}</FormAlert>
        <FormAlert tone="success">{state.ok ? state.message : null}</FormAlert>
        <label htmlFor="reminderTime" className="text-sm font-medium">
          Heure du rappel
        </label>
        <select id="reminderTime" name="reminderTime" defaultValue={reminderTime ?? ""} className="h-12 rounded-xl border border-input bg-card px-3 md:h-11">
          <option value="">Pas de rappel</option>
          {TIMES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <SubmitButton className="w-fit">Enregistrer</SubmitButton>
      </form>
    </div>
  );
}
