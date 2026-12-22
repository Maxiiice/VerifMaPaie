import { readFileSync } from "node:fs";
import type { CapacitorConfig } from "@capacitor/cli";

/**
 * L'application charge le site VérifMaPaie (VMP_APP_URL, en https) dans une vue web native.
 * Les pages du site détectent l'application et utilisent les fonctions natives (voir lib/native du site).
 * À définir avant `npx cap sync` : VMP_APP_URL=https://votre-domaine.fr
 */
const url = (process.env.VMP_APP_URL ?? "").replace(/\/+$/, "");
const local = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2|192\.168\.\d+\.\d+)(:\d+)?$/.test(url);
if (!/^https:\/\//.test(url) && !local) {
  throw new Error("VMP_APP_URL manquant ou invalide : indiquez l'adresse https du site, par exemple VMP_APP_URL=https://verifmapaie.fr");
}
const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

const config: CapacitorConfig = {
  appId: "fr.verifmapaie.app",
  appName: "VérifMaPaie",
  webDir: "www",
  // Reconnu par le serveur (statistiques par plateforme, mise à jour obligatoire)
  ios: { appendUserAgent: `VerifMaPaieApp/ios/${version}`, contentInset: "never", backgroundColor: "#fbf8f1" },
  android: { appendUserAgent: `VerifMaPaieApp/android/${version}`, backgroundColor: "#fbf8f1" },
  server: {
    url: `${url}/app`,
    cleartext: local,
    // Page embarquée quand le site est injoignable (pas de réseau, serveur arrêté)
    errorPath: "offline.html",
  },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: "#fbf8f1", showSpinner: false },
    SystemBars: { insetsHandling: "css", initialViewportFitValueHint: "cover" },
    PushNotifications: { presentationOptions: ["alert", "sound"] },
  },
};

export default config;
