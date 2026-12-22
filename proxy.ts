import { getToken } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { getMaintenance } from "@/lib/server/settings";

/**
 * Proxy (ex-middleware) :
 * - mode maintenance (sauf /admin et l'authentification) ;
 * - redirection rapide vers la connexion si aucun cookie de session n'est présent.
 * La vraie vérification d'accès est faite au plus près des données (lib/server/dal.ts).
 */
const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const isAdmin = pathname.startsWith("/admin");
  // Authentification et configuration de l'application mobile : joignables pendant la maintenance
  const bypass = pathname.startsWith("/api/auth") || pathname === "/api/app/config";

  if (!isAdmin && !bypass && pathname !== "/maintenance") {
    const maintenance = await getMaintenance().catch(() => ({ enabled: false, message: "" }));
    if (maintenance.enabled) {
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "maintenance" }, { status: 503 });
      return NextResponse.rewrite(new URL("/maintenance", req.url), { status: 503 });
    }
  }

  const hasSession = SESSION_COOKIES.some((c) => req.cookies.has(c));
  if (!hasSession && pathname.startsWith("/app")) {
    const url = new URL("/connexion", req.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  if (!hasSession && isAdmin && pathname !== "/admin/connexion") {
    return NextResponse.redirect(new URL("/admin/connexion", req.url));
  }
  if (hasSession && isAdmin && pathname !== "/admin/connexion") {
    // Défense en profondeur : un jeton non administrateur reçoit un vrai 403 avant tout rendu.
    const secure = req.cookies.has(SESSION_COOKIES[1]);
    const token = await getToken({ req, secret: process.env.AUTH_SECRET!, secureCookie: secure, salt: secure ? SESSION_COOKIES[1] : SESSION_COOKIES[0] }).catch(() => null);
    if (!token) return NextResponse.redirect(new URL("/admin/connexion", req.url));
    if (token.role !== "SUPER_ADMIN") return new NextResponse("Accès refusé", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons|sw.js|manifest.webmanifest|icon.svg|apple-icon|opengraph-image|robots.txt|sitemap.xml).*)"],
};
