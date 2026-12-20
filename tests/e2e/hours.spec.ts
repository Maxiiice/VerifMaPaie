import { expect, test } from "@playwright/test";

const email = `e2e-${Date.now()}@example.test`;
const password = "motdepasse2026";

test("inscription → contrat → saisie manuelle → calendrier", async ({ page }) => {
  await page.goto("/inscription");
  await page.getByLabel("Prénom (facultatif)").fill("Camille");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await page.waitForURL(/\/app/);

  await page.goto("/app/contrats/nouveau");
  await page.getByLabel("Nom du contrat").fill("Intérim entrepôt");
  await page.getByLabel("Employeur ou agence d'intérim").fill("Agence Test");
  await page.getByLabel("Heures par semaine").fill("35");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Intérim entrepôt" })).toBeVisible();

  await page.goto("/app/heures/nouveau?jour=2026-03-10");
  await page.getByLabel("Début").fill("08:00");
  await page.getByLabel("Fin", { exact: true }).fill("17:00");
  await page.getByLabel("Pause (minutes)").fill("60");
  await page.getByRole("button", { name: "Ajouter le pointage" }).click();
  await page.waitForURL(/jour=2026-03-10/);
  await expect(page.getByText("08:00 – 17:00")).toBeVisible();
  await expect(page.getByText("8 h 00").first()).toBeVisible();
});

test("la page d'accueil se charge et propose l'inscription", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("vérifiée");
  await expect(page.getByRole("link", { name: /Créer mon espace/ })).toBeVisible();
});
