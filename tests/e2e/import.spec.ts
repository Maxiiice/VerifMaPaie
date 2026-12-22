import { expect, test } from "@playwright/test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { samplePayslipPdf } from "../../lib/payslip/sample-pdf";
import { winAnsi } from "../../lib/pdf/win-ansi";

const email = `e2e-import-${Date.now()}@example.test`;
const password = "motdepasse2026";

/** Contrat de mission fictif, en texte simple. */
async function contractPdf(lines: string[]) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595, 842]);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  lines.forEach((l, i) => page.drawText(winAnsi(l), { x: 40, y: 800 - i * 16, size: 10, font }));
  return Buffer.from(await doc.save());
}

const slip = (month: string, rate: number) =>
  samplePayslipPdf({
    title: "BULLETIN DE PAIE",
    employer: "Agence Rapide Interim SAS",
    period: `Période du 01/${month}/2026 au 28/${month}/2026`,
    rows: [
      { label: "Heures normales", base: 151.67, rate, amount: Math.round(151.67 * rate * 100) / 100 },
      { label: "Indemnité de fin de mission", base: 1800, rate: 10, amount: 180 },
    ],
    totals: [
      { label: "Salaire brut", amount: 2000 },
      { label: "Net payé", amount: 1560 },
    ],
  }).then((b) => Buffer.from(b));

test("import initial : bulletins + contrat → récapitulatif → contrat et profils créés", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/inscription");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page).toHaveURL(/\/app\/bienvenue/, { timeout: 20_000 });

  await page.getByRole("link", { name: /tout importer d'un coup/ }).click();
  await expect(page.getByRole("heading", { name: "Importer mes bulletins et contrats" })).toBeVisible({ timeout: 20_000 });

  const contract = await contractPdf([
    "CONTRAT DE MISSION - TRAVAIL TEMPORAIRE",
    "Entreprise de travail temporaire : Agence Rapide Interim SAS",
    "Entreprise utilisatrice : Logistique du Nord",
    "Date de début de mission : 05/01/2026",
    "Durée hebdomadaire : 35 heures",
    "Le salarié s'engage à respecter le règlement intérieur. Article 3 : période d'essai.",
  ]);
  await page.locator("#import-files").setInputFiles([
    { name: "contrat-mission.pdf", mimeType: "application/pdf", buffer: contract },
    { name: "janvier.pdf", mimeType: "application/pdf", buffer: await slip("01", 12) },
    { name: "fevrier.pdf", mimeType: "application/pdf", buffer: await slip("02", 12) },
    { name: "mars.pdf", mimeType: "application/pdf", buffer: await slip("03", 12.5) },
    { name: "facture.pdf", mimeType: "application/pdf", buffer: await contractPdf(["Facture 42", "Total TTC 120,00"]) },
  ]);
  await expect(page.getByText("5 fichier(s) traité(s)")).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("Ni bulletin ni contrat reconnu").first()).toBeVisible();

  await page.getByRole("link", { name: "Voir le récapitulatif" }).click();
  await expect(page.getByRole("heading", { name: "Vérifiez avant de valider" })).toBeVisible({ timeout: 20_000 });
  const card = page.getByRole("region", { name: /Logistique du Nord/ });
  await expect(card.getByText("3 bulletin(s) · 2 version(s) de profil de paie")).toBeVisible();
  await expect(card.getByLabel("Type de contrat")).toHaveValue("INTERIM");
  await expect(card.getByLabel("Début", { exact: true })).toHaveValue("2026-01-05");
  await expect(card.getByLabel("Entreprise utilisatrice (facultatif)")).toHaveValue("Logistique du Nord");
  await expect(card.getByText("À partir du 01/03/2026")).toBeVisible();
  await expect(card.getByText("Changement : Taux horaire")).toBeVisible();
  await expect(page.getByText(/Non reconnus, ignorés : facture\.pdf/)).toBeVisible();

  await card.getByLabel("Nom du contrat").fill("Mission Logistique du Nord");
  await page.getByRole("button", { name: "Valider et créer" }).click();
  await expect(page).toHaveURL(/\/app\/contrats\?import=ok/, { timeout: 40_000 });
  await expect(page.getByText("Import terminé")).toBeVisible();
  await page.getByRole("link", { name: /Mission Logistique du Nord/ }).click();
  await page.getByRole("link", { name: "Profil de paie", exact: true }).click();
  await expect(page.getByLabel("Taux horaire brut")).toHaveValue(/12,5/);

  await page.goto("/app/bulletins");
  await expect(page.getByText("mars 2026").first()).toBeVisible();
  await page.goto("/app/import");
  await expect(page.getByRole("heading", { name: /Documents reçus/ })).toHaveCount(0);
});
