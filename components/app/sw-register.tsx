"use client";

import { useEffect } from "react";

export function SwRegister() {
  useEffect(() => {
    // Application installée (écran d'accueil) : comptée à part dans les statistiques d'usage
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const secure = location.protocol === "https:" ? "; secure" : "";
    const has = document.cookie.split("; ").includes("vmp_client=pwa");
    if (standalone && !has) document.cookie = `vmp_client=pwa; path=/; max-age=31536000; samesite=lax${secure}`;
    else if (!standalone && has) document.cookie = `vmp_client=; path=/; max-age=0; samesite=lax${secure}`;
    if (!("serviceWorker" in navigator) || process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  }, []);
  return null;
}
