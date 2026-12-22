/**
 * Plateforme d'où vient une requête, pour les statistiques d'usage.
 * L'application mobile se signale par son agent utilisateur (« … VerifMaPaieApp/ios/1.4.0 ») ; un client natif
 * peut aussi envoyer l'en-tête « x-vmp-client: ios/1.4.0 » (ou android/…) ;
 * la PWA installée pose le cookie « vmp_client=pwa » ; tout le reste compte comme « web ».
 */
export type ClientPlatform = "web" | "pwa" | "ios" | "android";

export const CLIENT_HEADER = "x-vmp-client";
export const CLIENT_COOKIE = "vmp_client";

export function parseClientHeader(value: string | null | undefined): { platform: "ios" | "android"; version: string | null } | null {
  const m = /^(ios|android)(?:\/(\d{1,3}(?:\.\d{1,4}){0,3}))?$/i.exec((value ?? "").trim());
  return m ? { platform: m[1].toLowerCase() as "ios" | "android", version: m[2] ?? null } : null;
}

/** Jeton ajouté à l'agent utilisateur par l'application (capacitor.config.ts : appendUserAgent). */
const APP_UA = /\bVerifMaPaieApp\/(ios|android)\/(\d{1,3}(?:\.\d{1,4}){0,3})\b/i;

/** Client natif de la requête, au format de l'en-tête (« ios/1.2.0 ») : l'en-tête d'abord, sinon l'agent utilisateur. */
export function nativeClientOf(header: string | null | undefined, userAgent: string | null | undefined): string | null {
  if (parseClientHeader(header)) return header!.trim();
  const m = APP_UA.exec(userAgent ?? "");
  return m ? `${m[1].toLowerCase()}/${m[2]}` : null;
}

export function platformOf(header: string | null | undefined, cookie: string | null | undefined, userAgent?: string | null): ClientPlatform {
  return parseClientHeader(nativeClientOf(header, userAgent))?.platform ?? (cookie === "pwa" ? "pwa" : "web");
}

/** Compare deux versions « 1.2.10 » : négatif si a < b. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

export const PLATFORM_LABEL: Record<ClientPlatform, string> = { web: "Navigateur", pwa: "Application installée (PWA)", ios: "Application iOS", android: "Application Android" };
