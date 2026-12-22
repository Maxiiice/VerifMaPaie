"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { shareDownload } from "@/lib/native/files";
import { nativePlatform, type NativePlatform } from "@/lib/native/platform";
import { refreshNativePush } from "@/lib/native/push";
import { AppLock } from "./app-lock";
import { UpdateGate } from "./update-gate";

/** Lien vers un fichier du site (téléchargement, original d'un bulletin) plutôt qu'une page. */
function isFileLink(a: HTMLAnchorElement, url: URL) {
  return url.origin === location.origin && (a.hasAttribute("download") || a.target === "_blank");
}

/**
 * Fonctions de l'application iOS / Android, chargées seulement dans l'application (voir NativeBridge).
 * Dans l'application : écran de lancement, couleur des barres système, retour arrière (bouton Android, bord
 * gauche sur iOS), liens externes dans le navigateur intégré, fichiers via la feuille de partage, ouverture d'une
 * notification, verrouillage biométrique et mise à jour obligatoire.
 */
export function NativeShell() {
  const [platform, setPlatform] = useState<NativePlatform | null>(null);
  const router = useRouter();

  useEffect(() => {
    const p = nativePlatform();
    if (!p) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- détection unique après hydratation (window.Capacitor)
    setPlatform(p);
    const root = document.documentElement;
    root.classList.add("native-app", `native-${p}`);
    const cleanups: (() => void)[] = [];
    let disposed = false;
    const keep = (h: Promise<{ remove: () => Promise<void> }>) =>
      void h.then((handle) => (disposed ? void handle.remove() : cleanups.push(() => void handle.remove())));

    void (async () => {
      const [{ SystemBars, SystemBarsStyle }, { App }, { PushNotifications }] = await Promise.all([
        import("@capacitor/core"),
        import("@capacitor/app"),
        import("@capacitor/push-notifications"),
      ]);
      if (disposed) return;

      // Texte des barres système lisible sur le thème choisi dans l'application
      const syncBars = () => void SystemBars.setStyle({ style: root.dataset.theme === "dark" ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined);
      syncBars();
      const mo = new MutationObserver(syncBars);
      mo.observe(root, { attributes: true, attributeFilter: ["data-theme"] });
      cleanups.push(() => mo.disconnect());

      if (p === "android") {
        keep(App.addListener("backButton", ({ canGoBack }) => (canGoBack ? history.back() : void App.minimizeApp())));
        void PushNotifications.createChannel({ id: "rappels", name: "Rappels de pointage", description: "Rappel quand rien n'est pointé à l'heure choisie", importance: 4 }).catch(() => undefined);
      } else {
        // Balayer depuis le bord gauche revient en arrière, comme partout sur iOS
        void App.toggleEdgeGestureHandler({ enabled: true }).catch(() => undefined);
        keep(App.addListener("edgeGesture", (e) => e.phase === "commit" && e.swipeEdge === "left" && history.length > 1 && history.back()));
      }

      // Notification touchée : ouvre la page indiquée (chemin interne uniquement)
      keep(
        PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
          const url = (notification.data as { url?: unknown } | undefined)?.url;
          router.push(typeof url === "string" && url.startsWith("/") && !url.startsWith("//") ? url : "/app");
        }),
      );
      void refreshNativePush().catch(() => undefined);
    })();

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href, location.href);
      if (isFileLink(a, url)) {
        e.preventDefault();
        root.setAttribute("aria-busy", "true");
        shareDownload(url.href)
          .then((shared) => {
            if (!shared) location.assign(url.href);
          })
          .catch(() => location.assign(url.href))
          .finally(() => root.removeAttribute("aria-busy"));
        return;
      }
      if (url.origin !== location.origin && /^https?:$/.test(url.protocol)) {
        e.preventDefault();
        void import("@capacitor/browser").then(({ Browser }) => Browser.open({ url: url.href }));
      }
    };
    document.addEventListener("click", onClick, true);
    cleanups.push(() => document.removeEventListener("click", onClick, true));

    return () => {
      disposed = true;
      cleanups.splice(0).forEach((f) => f());
      root.classList.remove("native-app", `native-${p}`);
    };
  }, [router]);

  if (!platform) return null;
  return (
    <>
      <AppLock />
      <UpdateGate />
    </>
  );
}
