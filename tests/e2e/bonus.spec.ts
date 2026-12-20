import { expect, test } from "@playwright/test";

test("simulateur public : brut → net avec les taux saisis", async ({ page }) => {
  await page.goto("/simulateur-brut-net");
  await page.getByLabel("Salaire brut mensuel").fill("2000");
  await page.getByLabel("Taux global de cotisations salariales").fill("22");
  const result = page.getByRole("region", { name: "Résultat de la simulation" });
  await expect(result).toContainText("1 560,00");
  await page.getByLabel("Taux de prélèvement à la source").fill("10");
  await expect(result).toContainText("Net payé");
  await expect(result).toContainText("1 404,00");
  await page.getByRole("radio", { name: "Net → brut" }).click();
  await page.getByLabel("Net avant impôt souhaité").fill("1560");
  await expect(result).toContainText("2 000,00");
});

test("démo : bulletin avec erreur, exports, réclamation, historique, congés", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/demo");
  await page.getByRole("button", { name: "Lancer la démo" }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 40_000 });
  await expect(page.getByText("données fictives, supprimées au bout de 24 h")).toBeVisible();

  await page.goto("/app/bulletins");
  await page.locator("a[href^='/app/bulletins/c']").first().click();
  await expect(page.getByRole("heading", { name: "Résultat du contrôle" })).toBeVisible({ timeout: 20_000 });
  const overtime = page.locator("details").filter({ hasText: "Heures supplémentaires" }).first();
  await expect(overtime).toContainText("Écart");
  await expect(overtime).toContainText("en votre défaveur");

  await page.getByRole("link", { name: "Réclamation" }).click();
  await expect(page.getByText("Montant estimé (brut)")).toBeVisible();
  await page.getByLabel("Ville (« Fait à … »)").fill("Lille");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger le courrier (PDF)" }).click();
  expect((await download).suggestedFilename()).toMatch(/^reclamation-\d{4}-\d{2}\.pdf$/);

  await page.goto("/app/heures/export");
  const csv = await page.request.get(await page.getByRole("link", { name: "Tableur (CSV)" }).getAttribute("href").then((h) => h!));
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("Date;Contrat;Mission");
  const pdf = await page.request.get(await page.getByRole("link", { name: "Relevé PDF" }).getAttribute("href").then((h) => h!));
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  await page.goto("/app/historique");
  await expect(page.getByText("Heures travaillées par mois")).toBeVisible();
  await expect(async () => {
    await page.getByRole("button", { name: /Voir les données/ }).click();
    await expect(page.getByRole("columnheader", { name: "Heures" })).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 15_000 });

  await page.goto("/app/conges");
  await page.getByLabel("Jours").fill("1");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Enregistré.")).toBeVisible();
  await expect(page.getByText("−1 j")).toBeVisible();
});
