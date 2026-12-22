import { generateKeyPairSync, sign } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { audiencesFor, resetJwksCache, verifyIdToken } from "@/lib/server/oauth-verify";

const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256", use: "sig" };

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(payload: object, opts: { kid?: string; key?: typeof privateKey; alg?: string } = {}) {
  const head = b64({ alg: opts.alg ?? "RS256", kid: opts.kid ?? "k1", typ: "JWT" });
  const body = b64(payload);
  const sig = sign("RSA-SHA256", Buffer.from(`${head}.${body}`), opts.key ?? privateKey).toString("base64url");
  return `${head}.${body}.${sig}`;
}

const NOW = Date.UTC(2026, 11, 22, 12, 0, 0);
const t = NOW / 1000;
let calls = 0;
const fetcher = async () => {
  calls++;
  return { ok: true, json: async () => ({ keys: [jwk] }) };
};

const google = (extra: object = {}) =>
  jwt({ iss: "https://accounts.google.com", aud: "ios-client", sub: "1234567890", email: "Sam@Gmail.com", email_verified: true, name: "Sam", iat: t - 10, exp: t + 3600, ...extra });

describe("verifyIdToken", () => {
  beforeEach(() => {
    resetJwksCache();
    calls = 0;
  });

  it("accepte un jeton Google valide et normalise l'e-mail", async () => {
    const r = await verifyIdToken("google", google(), ["web-client", "ios-client"], { fetcher, now: NOW });
    expect(r).toEqual({ ok: true, claims: { sub: "1234567890", email: "sam@gmail.com", emailVerified: true, name: "Sam" } });
  });

  it("accepte Apple (email_verified en chaîne, audience = identifiant de l'app)", async () => {
    const tok = jwt({ iss: "https://appleid.apple.com", aud: "fr.verifmapaie.app", sub: "001.abc", email: "x@privaterelay.appleid.com", email_verified: "true", iat: t, exp: t + 600 });
    const r = await verifyIdToken("apple", tok, ["fr.verifmapaie.app"], { fetcher, now: NOW });
    expect(r.ok && r.claims).toEqual({ sub: "001.abc", email: "x@privaterelay.appleid.com", emailVerified: true, name: null });
  });

  it("refuse une signature d'une autre clé", async () => {
    expect(await verifyIdToken("google", jwt({ iss: "https://accounts.google.com", aud: "ios-client", sub: "1", exp: t + 60 }, { key: other.privateKey }), ["ios-client"], { fetcher, now: NOW })).toEqual({
      ok: false,
      reason: "signature",
    });
  });

  it("refuse un contenu modifié après signature", async () => {
    const [h, , s] = google().split(".");
    const forged = `${h}.${b64({ iss: "https://accounts.google.com", aud: "ios-client", sub: "admin", exp: t + 60 })}.${s}`;
    expect((await verifyIdToken("google", forged, ["ios-client"], { fetcher, now: NOW })).ok).toBe(false);
  });

  it("refuse une autre audience, un autre émetteur, un jeton expiré, alg none", async () => {
    expect(await verifyIdToken("google", google(), ["autre-app"], { fetcher, now: NOW })).toEqual({ ok: false, reason: "audience" });
    expect(await verifyIdToken("apple", google(), ["ios-client"], { fetcher, now: NOW })).toEqual({ ok: false, reason: "issuer" });
    expect(await verifyIdToken("google", google({ exp: t - 3600 }), ["ios-client"], { fetcher, now: NOW })).toEqual({ ok: false, reason: "expired" });
    expect(await verifyIdToken("google", google(), ["ios-client"], { fetcher, now: NOW + 2 * 3600_000 })).toEqual({ ok: false, reason: "expired" });
    const none = `${b64({ alg: "none", kid: "k1" })}.${b64({ iss: "https://accounts.google.com", aud: "ios-client", sub: "1", exp: t + 60 })}.`;
    expect(await verifyIdToken("google", none, ["ios-client"], { fetcher, now: NOW })).toEqual({ ok: false, reason: "malformed" });
  });

  it("e-mail non vérifié : signalé comme tel", async () => {
    const r = await verifyIdToken("google", google({ email_verified: false }), ["ios-client"], { fetcher, now: NOW });
    expect(r.ok && r.claims.emailVerified).toBe(false);
  });

  it("garde les clés en cache et recharge une seule fois pour une clé inconnue", async () => {
    await verifyIdToken("google", google(), ["ios-client"], { fetcher, now: NOW });
    await verifyIdToken("google", google(), ["ios-client"], { fetcher, now: NOW });
    expect(calls).toBe(1);
    expect(await verifyIdToken("google", jwt({ iss: "https://accounts.google.com", aud: "ios-client", sub: "1", exp: t + 60 }, { kid: "inconnue" }), ["ios-client"], { fetcher, now: NOW })).toEqual({
      ok: false,
      reason: "signature",
    });
    expect(calls).toBe(2);
  });

  it("audiences lues dans l'environnement", () => {
    expect(audiencesFor("google", { GOOGLE_CLIENT_IDS: " a.apps , b.apps ," })).toEqual(["a.apps", "b.apps"]);
    expect(audiencesFor("apple", {})).toEqual([]);
  });
});
