import { expect, test } from "@playwright/test";
import { resetRateLimit } from "./global-setup";

const APP_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 VerifMaPaieApp/ios/1.0.0";

test("application mobile : reconnue à son agent utilisateur, onglets sur le côté en paysage", async ({ page, request }) => {
  // Le serveur répond pour la version de l'application (mise à jour, notifications configurées)
  const config = await (await request.get("/api/app/config", { headers: { "user-agent": APP_UA } })).json();
  expect(config.client).toMatchObject({ platform: "ios", version: "1.0.0", updateRequired: false });
  expect(config.nativePush).toEqual({ ios: false, android: false });

  // Une inscription de plus dans la suite : on repart d'un compteur vide pour les suivantes
  await resetRateLimit();
  const email = `appli-${Date.now()}@example.test`;
  await page.goto("/inscription");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill("motdepasse2026");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });

  const nav = page.getByRole("navigation", { name: "Navigation de l'application" });
  // Portrait : barre d'onglets en bas
  await page.goto("/app/heures");
  await expect(nav).toHaveCount(1);
  let box = (await nav.boundingBox())!;
  expect(box.y + box.height).toBeGreaterThan(page.viewportSize()!.height - 4);
  expect(box.width).toBeGreaterThan(300);

  // Téléphone en paysage (ou écran extérieur d'un iPhone Duo) : onglets sur le côté, contenu à droite
  await page.setViewportSize({ width: 860, height: 412 });
  await expect(nav).toHaveCount(1);
  box = (await nav.boundingBox())!;
  expect(box.x).toBeLessThan(10);
  expect(box.width).toBeLessThan(100);
  await expect(nav.getByRole("link", { name: "Heures" })).toHaveAttribute("aria-current", "page");
  const main = (await page.locator("main").boundingBox())!;
  expect(main.x).toBeGreaterThanOrEqual(box.x + box.width - 1);
  await nav.getByRole("link", { name: "Bulletins" }).click();
  await expect(page).toHaveURL(/\/app\/bulletins$/);

  // Hors de l'application (aucun pont natif) : pas de verrou ni d'écran de mise à jour
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("html")).not.toHaveClass(/native-app/);
});
