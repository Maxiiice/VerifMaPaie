import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

/**
 * Vérification des jetons d'identité « Continuer avec Google / Apple » envoyés par l'application mobile.
 * Jeton JWT RS256 signé par le fournisseur : signature contrôlée avec ses clés publiques (JWKS, gardées 1 h),
 * puis émetteur, audience (nos identifiants d'application) et expiration.
 * Sans « server-only » ni base : testable directement.
 */
export type OAuthProvider = "google" | "apple";

export type OAuthClaims = { sub: string; email: string | null; emailVerified: boolean; name: string | null };

type Jwk = JsonWebKey & { kid?: string; kty?: string };
type Fetcher = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

const PROVIDERS: Record<OAuthProvider, { jwks: string; issuers: string[] }> = {
  google: { jwks: "https://www.googleapis.com/oauth2/v3/certs", issuers: ["https://accounts.google.com", "accounts.google.com"] },
  apple: { jwks: "https://appleid.apple.com/auth/keys", issuers: ["https://appleid.apple.com"] },
};

const JWKS_TTL = 3600_000;
const SKEW_S = 60;
const cache = new Map<string, { keys: Jwk[]; at: number }>();

export function resetJwksCache() {
  cache.clear();
}

async function jwks(url: string, fetcher: Fetcher, refresh: boolean): Promise<Jwk[]> {
  const hit = cache.get(url);
  if (hit && !refresh && Date.now() - hit.at < JWKS_TTL) return hit.keys;
  const res = await fetcher(url);
  if (!res.ok) throw new Error("jwks");
  const keys = ((await res.json()) as { keys?: Jwk[] })?.keys ?? [];
  cache.set(url, { keys, at: Date.now() });
  return keys;
}

const part = (s: string) => {
  try {
    return JSON.parse(Buffer.from(s, "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return null;
  }
};

/** « true », true → vrai ; Apple envoie des chaînes, Google des booléens. */
const truthy = (v: unknown) => v === true || v === "true";

export type VerifyResult = { ok: true; claims: OAuthClaims } | { ok: false; reason: "malformed" | "signature" | "issuer" | "audience" | "expired" | "keys" };

export async function verifyIdToken(
  provider: OAuthProvider,
  token: string,
  audiences: string[],
  opts: { fetcher?: Fetcher; now?: number } = {},
): Promise<VerifyResult> {
  const fetcher = opts.fetcher ?? ((url: string) => fetch(url, { cache: "no-store" }));
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return { ok: false, reason: "malformed" };
  const header = part(h);
  const payload = part(p);
  if (!header || !payload || header.alg !== "RS256" || typeof header.kid !== "string") return { ok: false, reason: "malformed" };

  const conf = PROVIDERS[provider];
  let key: Jwk | undefined;
  try {
    key = (await jwks(conf.jwks, fetcher, false)).find((k) => k.kid === header.kid);
    // Clé tournée chez le fournisseur : on recharge une fois
    if (!key) key = (await jwks(conf.jwks, fetcher, true)).find((k) => k.kid === header.kid);
  } catch {
    return { ok: false, reason: "keys" };
  }
  if (!key || key.kty !== "RSA") return { ok: false, reason: "signature" };
  let valid = false;
  try {
    valid = verify("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key, format: "jwk" }), Buffer.from(s, "base64url"));
  } catch {
    valid = false;
  }
  if (!valid) return { ok: false, reason: "signature" };

  if (typeof payload.iss !== "string" || !conf.issuers.includes(payload.iss)) return { ok: false, reason: "issuer" };
  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.some((a) => typeof a === "string" && audiences.includes(a))) return { ok: false, reason: "audience" };
  if (typeof payload.exp !== "number" || payload.exp + SKEW_S < now) return { ok: false, reason: "expired" };
  if (typeof payload.iat === "number" && payload.iat - SKEW_S > now) return { ok: false, reason: "expired" };
  if (typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255) return { ok: false, reason: "malformed" };

  const email = typeof payload.email === "string" && payload.email.length <= 191 ? payload.email.trim().toLowerCase() : null;
  return {
    ok: true,
    claims: {
      sub: payload.sub,
      email,
      emailVerified: !!email && truthy(payload.email_verified),
      name: typeof payload.name === "string" ? payload.name.slice(0, 120) : null,
    },
  };
}

/** Identifiants d'application acceptés (variables d'environnement séparées par des virgules). */
export function audiencesFor(provider: OAuthProvider, env: Record<string, string | undefined> = process.env): string[] {
  const raw = provider === "google" ? env.GOOGLE_CLIENT_IDS : env.APPLE_AUDIENCES;
  return (raw ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
