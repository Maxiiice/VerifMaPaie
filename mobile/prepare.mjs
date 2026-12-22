// Prépare le dossier www embarqué (page hors ligne) avec l'adresse du site, avant `cap sync`.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const url = (process.env.VMP_APP_URL ?? "").replace(/\/+$/, "");
if (!/^https?:\/\/[^\s"'<>]+$/.test(url)) {
  console.error("VMP_APP_URL manquant ou invalide (ex. VMP_APP_URL=https://verifmapaie.fr).");
  process.exit(1);
}
mkdirSync(new URL("./www/", import.meta.url), { recursive: true });
for (const f of ["index.html", "offline.html"]) {
  const html = readFileSync(new URL(`./templates/${f}`, import.meta.url), "utf8").replaceAll("__VMP_APP_URL__", url);
  writeFileSync(new URL(`./www/${f}`, import.meta.url), html);
}
console.log(`www/ prêt pour ${url}`);
