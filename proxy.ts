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
  const isAuthApi = pathname.startsWith("/api/auth");

  if (!isAdmin && !isAuthApi && pathname !== "/maintenance") {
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
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons|sw.js|manifest.webmanifest|icon.svg|apple-icon|opengraph-image|robots.txt|sitemap.xml).*)"],
};
