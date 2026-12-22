/**
 * Notifications natives de l'application mobile, sans SDK tiers :
 * - iOS : APNs en HTTP/2, authentification par jeton (clé .p8, JWT ES256) ;
 * - Android : Firebase Cloud Messaging HTTP v1 (compte de service, JWT RS256 échangé contre un jeton OAuth).
 * Module sans « server-only » : il sert aussi au script planifié des rappels (tsx).
 * Aucune donnée personnelle dans les notifications : titre, texte générique et lien interne.
 */
import { createPrivateKey, sign } from "node:crypto";
import { connect } from "node:http2";

export type NativePlatform = "ios" | "android";
type Env = Record<string, string | undefined>;
export type NativeMessage = { title: string; body: string; url?: string };
export type SendResult = { ok: true } | { ok: false; invalidToken: boolean; error: string };

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const jsonPart = (o: unknown) => b64url(JSON.stringify(o));

/** Clés collées dans une variable d'environnement : « \n » littéraux remis en retours à la ligne. */
export const pemFromEnv = (v: string) => v.replace(/\\n/g, "\n").trim();

// ---------- APNs ----------

export type ApnsConfig = { keyId: string; teamId: string; privateKey: string; bundleId: string; production: boolean };

export function apnsConfigFromEnv(env: Env = process.env): ApnsConfig | null {
  const { APNS_KEY_ID, APNS_TEAM_ID, APNS_PRIVATE_KEY, APNS_BUNDLE_ID, APNS_ENV } = env;
  if (!APNS_KEY_ID || !APNS_TEAM_ID || !APNS_PRIVATE_KEY) return null;
  return {
    keyId: APNS_KEY_ID,
    teamId: APNS_TEAM_ID,
    privateKey: pemFromEnv(APNS_PRIVATE_KEY),
    bundleId: APNS_BUNDLE_ID || "fr.verifmapaie.app",
    production: APNS_ENV !== "sandbox",
  };
}

/** Jeton d'authentification APNs (valable 1 h côté Apple ; on le renouvelle toutes les 50 min). */
export function apnsJwt(cfg: Pick<ApnsConfig, "keyId" | "teamId" | "privateKey">, now = Date.now()): string {
  const input = `${jsonPart({ alg: "ES256", kid: cfg.keyId })}.${jsonPart({ iss: cfg.teamId, iat: Math.floor(now / 1000) })}`;
  const sig = sign("sha256", Buffer.from(input), { key: createPrivateKey(cfg.privateKey), dsaEncoding: "ieee-p1363" });
  return `${input}.${b64url(sig)}`;
}

export function apnsPayload(msg: NativeMessage) {
  return { aps: { alert: { title: msg.title, body: msg.body }, sound: "default" }, ...(msg.url ? { url: msg.url } : {}) };
}

/** Réponses APNs qui signifient que le jeton ne sert plus (application désinstallée, jeton d'un autre environnement). */
export function apnsTokenInvalid(status: number, reason: string | undefined): boolean {
  return status === 410 || (status === 400 && ["BadDeviceToken", "DeviceTokenNotForTopic"].includes(reason ?? ""));
}

let apnsCache: { jwt: string; at: number; key: string } | null = null;

export async function sendApns(cfg: ApnsConfig, token: string, msg: NativeMessage): Promise<SendResult> {
  if (!/^[0-9a-f]{32,200}$/i.test(token)) return { ok: false, invalidToken: true, error: "jeton mal formé" };
  const cacheKey = `${cfg.teamId}:${cfg.keyId}`;
  if (!apnsCache || apnsCache.key !== cacheKey || Date.now() - apnsCache.at > 50 * 60_000) apnsCache = { jwt: apnsJwt(cfg), at: Date.now(), key: cacheKey };
  const host = cfg.production ? "https://api.push.apple.com" : "https://api.sandbox.push.apple.com";
  const body = JSON.stringify(apnsPayload(msg));
  return new Promise<SendResult>((resolve) => {
    const client = connect(host);
    const done = (r: SendResult) => {
      client.close();
      resolve(r);
    };
    client.on("error", (e) => done({ ok: false, invalidToken: false, error: e.message }));
    client.setTimeout(15_000, () => done({ ok: false, invalidToken: false, error: "délai dépassé" }));
    const req = client.request({
      ":method": "POST",
      ":path": `/3/device/${token}`,
      authorization: `bearer ${apnsCache!.jwt}`,
      "apns-topic": cfg.bundleId,
      "apns-push-type": "alert",
      "apns-priority": "10",
      "apns-expiration": String(Math.floor(Date.now() / 1000) + 3600),
      "content-type": "application/json",
    });
    let status = 0;
    let data = "";
    req.on("response", (h) => (status = Number(h[":status"])));
    req.setEncoding("utf8");
    req.on("data", (c: string) => (data += c));
    req.on("end", () => {
      if (status === 200) return done({ ok: true });
      let reason: string | undefined;
      try {
        reason = (JSON.parse(data) as { reason?: string }).reason;
      } catch {}
      done({ ok: false, invalidToken: apnsTokenInvalid(status, reason), error: `APNs ${status} ${reason ?? ""}`.trim() });
    });
    req.on("error", (e) => done({ ok: false, invalidToken: false, error: e.message }));
    req.end(body);
  });
}

// ---------- FCM ----------

export type FcmServiceAccount = { project_id: string; client_email: string; private_key: string; token_uri?: string };

/** FCM_SERVICE_ACCOUNT : le JSON du compte de service Firebase, tel quel ou encodé en base64. */
export function fcmConfigFromEnv(env: Env = process.env): FcmServiceAccount | null {
  const raw = env.FCM_SERVICE_ACCOUNT?.trim();
  if (!raw) return null;
  try {
    const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
    const sa = JSON.parse(json) as FcmServiceAccount;
    if (!sa.project_id || !sa.client_email || !sa.private_key) return null;
    return { ...sa, private_key: pemFromEnv(sa.private_key) };
  } catch {
    return null;
  }
}

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const GOOGLE_TOKEN_URI = "https://oauth2.googleapis.com/token";

/** Assertion signée échangée contre un jeton d'accès OAuth (flux « compte de service »). */
export function googleAssertion(sa: FcmServiceAccount, now = Date.now()): string {
  const iat = Math.floor(now / 1000);
  const input = `${jsonPart({ alg: "RS256", typ: "JWT" })}.${jsonPart({ iss: sa.client_email, scope: FCM_SCOPE, aud: sa.token_uri || GOOGLE_TOKEN_URI, iat, exp: iat + 3600 })}`;
  const sig = sign("sha256", Buffer.from(input), createPrivateKey(sa.private_key));
  return `${input}.${b64url(sig)}`;
}

export function fcmMessage(token: string, msg: NativeMessage) {
  return {
    message: {
      token,
      notification: { title: msg.title, body: msg.body },
      data: msg.url ? { url: msg.url } : {},
      android: { priority: "HIGH", ttl: "3600s", notification: { channel_id: "rappels" } },
    },
  };
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

let fcmCache: { token: string; exp: number; email: string } | null = null;

async function fcmAccessToken(sa: FcmServiceAccount, fetcher: FetchLike): Promise<string> {
  if (fcmCache && fcmCache.email === sa.client_email && fcmCache.exp > Date.now() + 60_000) return fcmCache.token;
  const res = await fetcher(sa.token_uri || GOOGLE_TOKEN_URI, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: googleAssertion(sa) }).toString(),
  });
  const j = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!res.ok || !j.access_token) throw new Error(`OAuth Google ${res.status}`);
  fcmCache = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000, email: sa.client_email };
  return j.access_token;
}

/** Erreurs FCM qui signifient que le jeton ne sert plus. */
export function fcmTokenInvalid(status: number, body: unknown): boolean {
  const err = (body as { error?: { status?: string; details?: { errorCode?: string }[] } })?.error;
  const codes = [err?.status, ...(err?.details ?? []).map((d) => d.errorCode)];
  return status === 404 || codes.includes("UNREGISTERED") || (status === 400 && codes.includes("INVALID_ARGUMENT"));
}

export async function sendFcm(sa: FcmServiceAccount, token: string, msg: NativeMessage, fetcher: FetchLike = fetch as unknown as FetchLike): Promise<SendResult> {
  try {
    const access = await fcmAccessToken(sa, fetcher);
    const res = await fetcher(`https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.project_id)}/messages:send`, {
      method: "POST",
      headers: { authorization: `Bearer ${access}`, "content-type": "application/json" },
      body: JSON.stringify(fcmMessage(token, msg)),
    });
    if (res.ok) return { ok: true };
    const body = await res.json().catch(() => null);
    return { ok: false, invalidToken: fcmTokenInvalid(res.status, body), error: `FCM ${res.status}` };
  } catch (e) {
    return { ok: false, invalidToken: false, error: (e as Error).message };
  }
}

/** Réinitialise les jetons gardés en mémoire (tests). */
export function resetPushCaches() {
  apnsCache = null;
  fcmCache = null;
}

/** Envoi vers un appareil selon sa plateforme ; « non configuré » si les clés du serveur manquent. */
export async function sendNative(platform: string, token: string, msg: NativeMessage, env: Env = process.env): Promise<SendResult> {
  if (platform === "ios") {
    const cfg = apnsConfigFromEnv(env);
    return cfg ? sendApns(cfg, token, msg) : { ok: false, invalidToken: false, error: "APNs non configuré" };
  }
  if (platform === "android") {
    const sa = fcmConfigFromEnv(env);
    return sa ? sendFcm(sa, token, msg) : { ok: false, invalidToken: false, error: "FCM non configuré" };
  }
  return { ok: false, invalidToken: true, error: "plateforme inconnue" };
}

export function nativePushConfigured(env: Env = process.env): Record<NativePlatform, boolean> {
  return { ios: !!apnsConfigFromEnv(env), android: !!fcmConfigFromEnv(env) };
}
