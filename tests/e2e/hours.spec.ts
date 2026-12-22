import { expect, test } from "@playwright/test";

const email = `e2e-${Date.now()}@example.test`;
const password = "motdepasse2026";

test("inscription → onboarding (contrat) → saisie manuelle → calendrier", async ({ page }) => {
  await page.goto("/inscription");
  await page.getByLabel("Prénom (facultatif)").fill("Camille");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page).toHaveURL(/\/app\/bienvenue/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "Pour commencer, votre contrat" })).toBeVisible();
  await page.getByLabel("Nom du contrat").fill("Intérim entrepôt");
  await page.getByLabel("Employeur ou agence d'intérim").fill("Agence Test");
  await page.getByLabel("Début", { exact: true }).fill("2026-01-01");
  await page.getByLabel("Heures par semaine").fill("35");
  await page.getByRole("button", { name: "Continuer" }).click();
  await expect(page.getByRole("heading", { name: "Les taux de votre bulletin" })).toBeVisible({ timeout: 20_000 });
  await page.getByRole("link", { name: "Plus tard, continuer" }).click();
  await page.getByRole("button", { name: "C'est parti" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bonjour Camille", { timeout: 20_000 });

  await page.goto("/app/heures/nouveau?jour=2026-03-10");
  await page.getByLabel("Début").fill("08:00");
  await page.getByLabel("Fin", { exact: true }).fill("17:00");
  await page.getByLabel("Pause dans cette plage (minutes)").fill("60");
  await page.getByRole("button", { name: "Ajouter le pointage" }).click();
  await expect(page).toHaveURL(/jour=2026-03-10/, { timeout: 20_000 });
  await expect(page.getByText("08:00 – 17:00")).toBeVisible();
  await expect(page.getByText("8 h 00").first()).toBeVisible();
});

test("journée coupée : deux plages saisies à la main, puis coupure au chrono", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });

  // Dimanche 12 avril 2026 : 08:00–12:00 puis reprise 17:00–21:00.
  await page.goto("/app/heures/nouveau?jour=2026-04-12");
  await page.getByLabel("Début").fill("08:00");
  await page.getByLabel("Fin", { exact: true }).fill("12:00");
  await page.getByLabel("Pause dans cette plage (minutes)").fill("0");
  await page.getByRole("button", { name: "Ajouter une coupure" }).click();
  const reprise = page.getByRole("group", { name: "Plage 2" });
  await reprise.getByLabel("Début").fill("17:00");
  await reprise.getByLabel("Fin", { exact: true }).fill("21:00");
  await page.getByRole("button", { name: "Ajouter le pointage" }).click();
  await expect(page).toHaveURL(/jour=2026-04-12/, { timeout: 20_000 });
  await expect(page.getByText("08:00 – 12:00")).toBeVisible();
  await expect(page.getByText("17:00 – 21:00")).toBeVisible();

  // Chrono : je commence, je dépointe pour une coupure, je reprends, je termine.
  await page.goto("/app");
  await page.getByRole("button", { name: "Je commence" }).click();
  await page.getByRole("button", { name: "Coupure (je dépointe)" }).click();
  await expect(page.getByText(/En coupure depuis/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/En coupure depuis/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Je reprends" }).click();
  await expect(page.getByRole("button", { name: "Je termine" })).toBeVisible();
  await page.getByRole("button", { name: "Je termine" }).click();
  await page.getByRole("button", { name: /Aucune|0 min|Pas de pause/ }).first().click();
  await expect(page.getByRole("button", { name: "Je commence" })).toBeVisible({ timeout: 20_000 });
});

test("la page d'accueil se charge et propose l'inscription", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("vérifiée");
  await expect(page.getByRole("link", { name: /Créer mon espace/ })).toBeVisible();
});

test("profil de paie → paie attendue recalculée", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });
  await page.goto("/app/contrats");
  await page.getByRole("link", { name: /Intérim entrepôt/ }).click();
  await page.getByRole("link", { name: "Profil de paie", exact: true }).click();
  await page.getByLabel("Applicable à partir du").fill("2026-03-01");
  await page.getByLabel("Taux horaire brut").fill("12,50");
  await page.getByRole("button", { name: "Valider ce profil" }).click();
  await expect(page).toHaveURL(/\/app\/contrats\/[^/]+$/, { timeout: 20_000 });
  await page.goto("/app/paie?mois=2026-03");
  const row = page.getByRole("row", { name: /Heures normales/ });
  await expect(row).toContainText("100,00");
  await expect(page.getByText("Indemnité de fin de mission")).toBeVisible();
});
