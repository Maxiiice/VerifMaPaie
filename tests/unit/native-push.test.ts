import { generateKeyPairSync, verify } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  apnsConfigFromEnv,
  apnsJwt,
  apnsPayload,
  apnsTokenInvalid,
  fcmConfigFromEnv,
  fcmMessage,
  fcmTokenInvalid,
  googleAssertion,
  nativePushConfigured,
  resetPushCaches,
  sendFcm,
  sendNative,
} from "@/lib/push/native";

const ec = generateKeyPairSync("ec", { namedCurve: "P-256" });
const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
const ecPem = ec.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const rsaPem = rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const sa = { project_id: "projet-test", client_email: "notif@projet-test.iam.gserviceaccount.com", private_key: rsaPem };

const parts = (jwt: string) => {
  const [h, p, s] = jwt.split(".");
  return { header: JSON.parse(Buffer.from(h, "base64url").toString()), payload: JSON.parse(Buffer.from(p, "base64url").toString()), input: `${h}.${p}`, sig: Buffer.from(s, "base64url") };
};

beforeEach(() => resetPushCaches());

describe("notifications natives : configuration", () => {
  it("rien n'est envoyé tant que les clés manquent", async () => {
    expect(nativePushConfigured({})).toEqual({ ios: false, android: false });
    expect(await sendNative("ios", "ab".repeat(32), { title: "t", body: "b" }, {})).toMatchObject({ ok: false, invalidToken: false });
    expect(await sendNative("windows", "x", { title: "t", body: "b" }, {})).toMatchObject({ ok: false, invalidToken: true });
  });

  it("clé APNs collée avec des « \\n » et compte de service en base64", () => {
    const apns = apnsConfigFromEnv({ APNS_KEY_ID: "KEY123", APNS_TEAM_ID: "TEAM456", APNS_PRIVATE_KEY: ecPem.replace(/\n/g, "\\n") });
    expect(apns).toMatchObject({ bundleId: "fr.verifmapaie.app", production: true, privateKey: ecPem.trim() });
    const b64 = Buffer.from(JSON.stringify({ ...sa, private_key: rsaPem.replace(/\n/g, "\\n") })).toString("base64");
    expect(fcmConfigFromEnv({ FCM_SERVICE_ACCOUNT: b64 })).toMatchObject({ project_id: "projet-test", private_key: rsaPem.trim() });
    expect(fcmConfigFromEnv({ FCM_SERVICE_ACCOUNT: "{pas du json" })).toBeNull();
    expect(nativePushConfigured({ APNS_KEY_ID: "K", APNS_TEAM_ID: "T", APNS_PRIVATE_KEY: ecPem, FCM_SERVICE_ACCOUNT: JSON.stringify(sa) })).toEqual({ ios: true, android: true });
  });
});

describe("APNs", () => {
  it("jeton ES256 signé avec la clé de l'équipe", () => {
    const now = Date.UTC(2026, 11, 22, 10);
    const jwt = parts(apnsJwt({ keyId: "KEY123", teamId: "TEAM456", privateKey: ecPem }, now));
    expect(jwt.header).toEqual({ alg: "ES256", kid: "KEY123" });
    expect(jwt.payload).toEqual({ iss: "TEAM456", iat: now / 1000 });
    expect(jwt.sig).toHaveLength(64);
    expect(verify("sha256", Buffer.from(jwt.input), { key: ec.publicKey, dsaEncoding: "ieee-p1363" }, jwt.sig)).toBe(true);
  });

  it("contenu et jetons périmés", () => {
    expect(apnsPayload({ title: "VérifMaPaie", body: "Rappel", url: "/app" })).toEqual({ aps: { alert: { title: "VérifMaPaie", body: "Rappel" }, sound: "default" }, url: "/app" });
    expect(apnsTokenInvalid(410, "Unregistered")).toBe(true);
    expect(apnsTokenInvalid(400, "BadDeviceToken")).toBe(true);
    expect(apnsTokenInvalid(429, "TooManyRequests")).toBe(false);
  });
});

describe("FCM", () => {
  it("assertion RS256 pour le jeton OAuth", () => {
    const jwt = parts(googleAssertion(sa, Date.UTC(2026, 11, 22, 10)));
    expect(jwt.header).toEqual({ alg: "RS256", typ: "JWT" });
    expect(jwt.payload).toMatchObject({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/firebase.messaging", aud: "https://oauth2.googleapis.com/token" });
    expect(jwt.payload.exp - jwt.payload.iat).toBe(3600);
    expect(verify("sha256", Buffer.from(jwt.input), rsa.publicKey, jwt.sig)).toBe(true);
  });

  it("envoi : jeton OAuth puis message, jeton OAuth réutilisé", async () => {
    const calls: { url: string; body: string }[] = [];
    const fetcher = async (url: string, init: { body: string }) => {
      calls.push({ url, body: init.body });
      if (url.includes("oauth2")) return { ok: true, status: 200, json: async () => ({ access_token: "acces", expires_in: 3600 }) };
      return { ok: true, status: 200, json: async () => ({ name: "projects/projet-test/messages/1" }) };
    };
    expect(await sendFcm(sa, "jeton-appareil", { title: "VérifMaPaie", body: "Rappel", url: "/app" }, fetcher)).toEqual({ ok: true });
    expect(await sendFcm(sa, "jeton-appareil", { title: "VérifMaPaie", body: "Rappel" }, fetcher)).toEqual({ ok: true });
    expect(calls.map((c) => c.url)).toEqual([
      "https://oauth2.googleapis.com/token",
      "https://fcm.googleapis.com/v1/projects/projet-test/messages:send",
      "https://fcm.googleapis.com/v1/projects/projet-test/messages:send",
    ]);
    expect(JSON.parse(calls[1].body)).toEqual(fcmMessage("jeton-appareil", { title: "VérifMaPaie", body: "Rappel", url: "/app" }));
  });

  it("jeton d'appareil désinscrit", async () => {
    const fetcher = async (url: string) =>
      url.includes("oauth2")
        ? { ok: true, status: 200, json: async () => ({ access_token: "acces" }) }
        : { ok: false, status: 404, json: async () => ({ error: { status: "NOT_FOUND", details: [{ errorCode: "UNREGISTERED" }] } }) };
    expect(await sendFcm(sa, "vieux", { title: "t", body: "b" }, fetcher)).toMatchObject({ ok: false, invalidToken: true });
    expect(fcmTokenInvalid(503, { error: { status: "UNAVAILABLE" } })).toBe(false);
  });
});
