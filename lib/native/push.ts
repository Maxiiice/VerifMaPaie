import { nativePlatform } from "./platform";

/**
 * Notifications de l'application mobile (APNs / FCM) pour les rappels de pointage.
 * L'état « activé » est gardé sur l'appareil ; le jeton est renvoyé au serveur à chaque ouverture
 * (les systèmes le changent de temps en temps).
 */
const PREF = "vmp_push";
const TOKEN = "vmp_push_token";

export type NativePushState = "on" | "off" | "denied";

async function prefs() {
  return (await import("@capacitor/preferences")).Preferences;
}

async function sendToken(token: string) {
  const platform = nativePlatform();
  if (!platform) return false;
  const res = await fetch("/api/push/native", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platform, token }) });
  return res.ok;
}

/** Enregistre l'appareil auprès d'Apple ou de Google et attend son jeton. */
async function register(): Promise<string> {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  let onToken!: (t: string) => void;
  let onError!: (e: Error) => void;
  const token = new Promise<string>((resolve, reject) => {
    onToken = resolve;
    onError = reject;
  });
  const handles = await Promise.all([
    PushNotifications.addListener("registration", (t) => onToken(t.value)),
    PushNotifications.addListener("registrationError", (e) => onError(new Error(e.error))),
  ]);
  const timer = setTimeout(() => onError(new Error("délai dépassé")), 20_000);
  try {
    await PushNotifications.register();
    return await token;
  } finally {
    clearTimeout(timer);
    handles.forEach((h) => void h.remove());
  }
}

export async function nativePushState(): Promise<NativePushState> {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  const perm = await PushNotifications.checkPermissions();
  if (perm.receive === "denied") return "denied";
  return (await (await prefs()).get({ key: PREF })).value === "on" && perm.receive === "granted" ? "on" : "off";
}

export async function enableNativePush(): Promise<NativePushState> {
  const { PushNotifications } = await import("@capacitor/push-notifications");
  let perm = await PushNotifications.checkPermissions();
  if (perm.receive !== "granted") perm = await PushNotifications.requestPermissions();
  if (perm.receive !== "granted") return perm.receive === "denied" ? "denied" : "off";
  const token = await register();
  if (!(await sendToken(token))) throw new Error("enregistrement refusé");
  const p = await prefs();
  await p.set({ key: PREF, value: "on" });
  await p.set({ key: TOKEN, value: token });
  return "on";
}

export async function disableNativePush(): Promise<NativePushState> {
  const p = await prefs();
  const token = (await p.get({ key: TOKEN })).value;
  if (token) await fetch("/api/push/native", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) }).catch(() => undefined);
  await p.remove({ key: TOKEN });
  await p.set({ key: PREF, value: "off" });
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.unregister().catch(() => undefined);
  return "off";
}

/** À l'ouverture : renvoie le jeton courant si l'utilisateur a activé les rappels sur cet appareil. */
export async function refreshNativePush() {
  if ((await nativePushState()) !== "on") return;
  const token = await register();
  const p = await prefs();
  if ((await sendToken(token)) || (await p.get({ key: TOKEN })).value !== token) await p.set({ key: TOKEN, value: token });
}
