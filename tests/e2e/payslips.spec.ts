import { expect, test } from "@playwright/test";
import { samplePayslipPdf } from "../../lib/payslip/sample-pdf";

const email = `e2e-bulletin-${Date.now()}@example.test`;
const password = "motdepasse2026";

test("bulletin : dépôt → lecture → écarts → rapport → préremplissage du profil", async ({ page }) => {
  await page.goto("/inscription");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });

  await page.goto("/app/contrats/nouveau");
  await page.getByLabel("Nom du contrat").fill("Mission quai");
  await page.getByLabel("Employeur ou agence d'intérim").fill("Agence Test");
  await page.getByLabel("Début", { exact: true }).fill("2026-01-01");
  await page.getByLabel("Heures par semaine").fill("35");
  await page.getByRole("button", { name: "Créer le contrat" }).click();
  await expect(page.getByRole("heading", { name: "Mission quai" })).toBeVisible();

  await page.goto("/app/heures/nouveau?jour=2026-03-10");
  await page.getByLabel("Début").fill("08:00");
  await page.getByLabel("Fin", { exact: true }).fill("17:00");
  await page.getByRole("button", { name: "Ajouter une pause non payée" }).click();
  await page.getByLabel("Pause de").fill("12:00");
  await page.getByLabel("jusqu'à").fill("13:00");
  await page.getByRole("button", { name: "Ajouter le pointage" }).click();
  await expect(page.getByText("08:00 – 17:00")).toBeVisible({ timeout: 20_000 });

  await page.goto("/app/contrats");
  await page.getByRole("link", { name: /Mission quai/ }).click();
  await page.getByRole("link", { name: "Profil de paie", exact: true }).click();
  await page.getByLabel("Applicable à partir du").fill("2026-03-01");
  await page.getByLabel("Taux horaire brut").fill("12,50");
  await page.getByRole("button", { name: "Valider ce profil" }).click();
  await expect(page).toHaveURL(/\/app\/contrats\/[^/]+$/, { timeout: 20_000 });

  // Bulletin fictif avec une erreur volontaire : 8 h × 12,50 € payées 95 € au lieu de 100 €.
  const pdf = await samplePayslipPdf({
    title: "BULLETIN DE PAIE",
    employer: "Agence Test",
    period: "Période du 01/03/2026 au 31/03/2026",
    rows: [
      { label: "Heures normales", base: 8, rate: 12.5, amount: 95 },
      { label: "Indemnité de fin de mission", base: 95, rate: 10, amount: 9.5 },
    ],
    totals: [
      { label: "Salaire brut", amount: 104.5 },
      { label: "Net payé", amount: 104.5 },
    ],
  });

  await page.goto("/app/bulletins/nouveau");
  await page.locator("input[type=file]").setInputFiles({ name: "bulletin-mars.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) });
  await page.getByRole("button", { name: "Analyser le bulletin" }).click();
  await expect(page).toHaveURL(/\/app\/bulletins\/(?!nouveau)[^/]+$/, { timeout: 30_000 });

  await expect(page.getByRole("heading", { name: "mars 2026" })).toBeVisible();
  const expectedLine = page.locator("details").filter({ hasText: "Heures normales" });
  await expect(expectedLine.first()).toContainText("Écart");
  await expect(page.getByText("en votre défaveur").first()).toBeVisible();
  await expect(page.locator("details").filter({ hasText: "Indemnité de fin de mission" }).first()).toContainText("Non paramétré");

  const reportUrl = await page.getByRole("link", { name: "Rapport PDF" }).getAttribute("href");
  const report = await page.request.get(reportUrl!);
  expect(report.status()).toBe(200);
  expect(report.headers()["content-type"]).toBe("application/pdf");
  expect((await report.body()).subarray(0, 4).toString()).toBe("%PDF");

  await page.getByRole("link", { name: "Utiliser ces taux pour mon profil" }).click();
  await expect(page.getByText("Prérempli depuis votre bulletin.")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByLabel("IFM")).toHaveValue("10");
  await expect(page.getByLabel("Applicable à partir du")).toHaveValue("2026-03-01");
});
