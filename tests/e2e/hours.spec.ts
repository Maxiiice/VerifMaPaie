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
  await page.getByRole("button", { name: "Ajouter une pause non payée" }).click();
  await page.getByLabel("Pause de").fill("12:00");
  await page.getByLabel("jusqu'à").fill("13:00");
  await page.getByRole("button", { name: "Ajouter le pointage" }).click();
  await expect(page).toHaveURL(/jour=2026-03-10/, { timeout: 20_000 });
  await expect(page.getByText("08:00 – 17:00")).toBeVisible();
  await expect(page.getByText("8 h 00").first()).toBeVisible();
});

test("poste de nuit avec pause non payée (saisie et chrono), formulaire vierge à chaque ouverture", async ({ page }) => {
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });

  // Dimanche 12 avril 2026 : 19:00 → 03:00, pause de 23:45 à 00:15 = un seul pointage de 7 h 30, dont 4 h 45 le dimanche.
  await page.goto("/app/heures/nouveau?jour=2026-04-12");
  await page.getByLabel("Début").fill("19:00");
  await page.getByLabel("Fin", { exact: true }).fill("03:00");
  await expect(page.getByText("Fin le lendemain (nuit).")).toBeVisible();
  await page.getByRole("button", { name: "Ajouter une pause non payée" }).click();
  await page.getByLabel("Pause de").fill("23:45");
  await page.getByLabel("jusqu'à").fill("00:15");
  await page.getByRole("button", { name: "Ajouter le pointage" }).click();
  await expect(page).toHaveURL(/jour=2026-04-12/, { timeout: 20_000 });
  await expect(page.getByText("19:00 – 03:00")).toBeVisible();
  await expect(page.getByText("7 h 30").first()).toBeVisible();
  await expect(page.getByText(/pause 30 min \(23:45–00:15\)/)).toBeVisible();

  // Nouvelle saisie depuis le relevé : le formulaire repart à zéro (pas la saisie précédente).
  await page.getByRole("link", { name: "Ajouter" }).first().click();
  await expect(page).toHaveURL(/heures\/nouveau/, { timeout: 20_000 });
  await expect(page.getByLabel("Début")).toHaveValue("08:00");
  await expect(page.getByRole("group", { name: "Pause 1" })).toHaveCount(0);

  // Chrono : je commence, pause non payée, je reprends, je termine : un seul pointage.
  await page.goto("/app");
  await page.getByRole("button", { name: "Je commence" }).click();
  await page.getByRole("button", { name: "Pause non payée (je dépointe)" }).click();
  await expect(page.getByText(/En pause depuis/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/En pause depuis/)).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Je reprends" }).click();
  await expect(page.getByRole("button", { name: "Je termine" })).toBeVisible();
  await page.getByRole("button", { name: "Je termine" }).click();
  await page.getByRole("button", { name: /Aucune/ }).first().click();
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
