import { execFileSync } from "node:child_process";
import { expect, test, type Page } from "@playwright/test";
import { generate } from "otplib";

/** Crée (ou réinitialise) un administrateur avec le script CLI et récupère sa clé TOTP. */
function createAdmin(email: string, password: string): string {
  const out = execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/create-admin.ts", "--email", email], {
    env: { ...process.env, ADMIN_PASSWORD: password },
    encoding: "utf8",
  });
  const secret = /saisissez la clé : ([A-Z2-7]+)/.exec(out)?.[1];
  if (!secret) throw new Error(`Clé TOTP introuvable dans la sortie du script :\n${out}`);
  return secret;
}

async function adminLogin(page: Page, email: string, password: string, secret: string) {
  await page.goto("/admin/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Code de vérification (6 chiffres)").fill(await generate({ secret }));
  await page.getByRole("button", { name: /Se connecter/ }).click();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible({ timeout: 20_000 });
}

test("administration : 2FA, accès direct journalisé, se connecter en tant que, audit, actions, contenu, parser, système", async ({ browser, page }) => {
  test.setTimeout(180_000);

  // Un utilisateur avec des données (compte démo), dans un contexte séparé.
  const userCtx = await browser.newContext({ locale: "fr-FR" });
  const userPage = await userCtx.newPage();
  await userPage.goto("/demo");
  await userPage.getByRole("button", { name: "Lancer la démo" }).click();
  await expect(userPage).toHaveURL(/\/app$/, { timeout: 40_000 });

  // Un utilisateur ordinaire ne voit pas l'administration.
  const forbidden = await userPage.request.get("/admin");
  expect(forbidden.status()).toBe(403);

  const email = `admin-${Date.now()}@verifmapaie.test`;
  const password = "Admin-e2e-password-2026";
  const secret = createAdmin(email, password);

  // Sans code TOTP, la connexion échoue.
  await page.goto("/admin/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByLabel("Code de vérification (6 chiffres)").fill("000000");
  await page.getByRole("button", { name: /Se connecter/ }).click();
  await expect(page.getByRole("alert").first()).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/connexion/);

  await adminLogin(page, email, password, secret);
  await expect(page.getByText("Inscrits", { exact: true })).toBeVisible();

  // Utilisateurs : filtre démo, fiche.
  await page.goto("/admin/utilisateurs?demo=oui&sort=createdAt&dir=desc");
  await page.locator("a[href^='/admin/utilisateurs/c']").first().click();
  // Accès direct : toutes les données visibles sans motif, consultation journalisée.
  await expect(page.getByRole("heading", { name: "Données du compte" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contrats et profils de paie" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Bulletins et rapports/ })).toBeVisible();
  await expect(page.getByText(/Profil applicable au/).first()).toBeVisible();
  const userUrl = page.url();
  const demoId = userUrl.split("/").pop()!.split("?")[0];

  // Fichier original : servi et journalisé.
  const href = await page.getByRole("link", { name: "Fichier original" }).first().getAttribute("href");
  const file = await page.request.get(href!);
  expect(file.status()).toBe(200);
  expect(file.headers()["content-type"]).toContain("application/pdf");

  // Se connecter en tant que : l'admin voit l'espace de l'utilisateur, ne peut pas supprimer le compte, puis revient.
  await page.getByRole("button", { name: "Se connecter en tant que" }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 20_000 });
  await expect(page.getByText("Mode administrateur")).toBeVisible();
  await page.goto("/app/compte");
  await expect(page.getByText("Mode administrateur")).toBeVisible();
  await page.getByRole("button", { name: "Revenir à l'admin" }).click();
  await expect(page).toHaveURL(new RegExp(`/admin/utilisateurs/${demoId}`), { timeout: 20_000 });
  await page.goto("/app");
  await expect(page.getByText("Mode administrateur")).toHaveCount(0);
  await page.goto(userUrl);

  // Suspension avec motif : la session de l'utilisateur est fermée.
  const statusForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Suspendre le compte" }) });
  await statusForm.getByLabel(/Motif/).fill("Test e2e : suspension temporaire du compte");
  await statusForm.getByRole("button", { name: "Suspendre le compte" }).click();
  await expect(page.getByText("Compte suspendu, sessions fermées.")).toBeVisible({ timeout: 15_000 });
  await userPage.goto("/app");
  await expect(userPage).toHaveURL(/\/connexion/, { timeout: 20_000 });
  await userCtx.close();

  // Journal d'audit : qui, quoi, quand, pourquoi.
  await page.goto(`/admin/audit?family=ACCESS&q=${encodeURIComponent(demoId)}`);
  const table = page.getByRole("table", { name: "Journal d'audit" });
  await expect(table).toContainText("VIEW_USER_DATA");
  await expect(table).toContainText("IMPERSONATE_START");
  await expect(table).toContainText("IMPERSONATE_STOP");
  await expect(table).toContainText("VIEW_PAYSLIP_FILE");
  await expect(table).toContainText(email);
  await page.goto("/admin/audit?family=USER");
  await expect(page.getByRole("table", { name: "Journal d'audit" })).toContainText("USER_SUSPEND");

  // Export CSV à motif.
  await page.goto("/admin/utilisateurs");
  await page.getByText("Exporter la sélection en CSV").click();
  await page.getByLabel(/Motif de l'export/).fill("Test e2e : export de contrôle");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Télécharger le CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/^utilisateurs-\d{4}-\d{2}-\d{2}\.csv$/);

  // Contenu : une page de blog avec aperçu.
  await page.goto("/admin/contenu/pages/nouvelle");
  await page.getByLabel("Titre").fill("Article de test e2e");
  await page.getByLabel("Adresse").fill(`article-e2e-${Date.now()}`);
  await page.getByLabel(/Description/).fill("Un article créé par le test de bout en bout.");
  await page.getByLabel("Texte (Markdown)").fill("## Intertitre\n\nDu **gras** et un [lien](/simulateur-brut-net).\n\n- un\n- deux");
  await page.getByRole("button", { name: "Aperçu" }).click();
  await expect(page.getByRole("heading", { name: "Intertitre" })).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL(/\/admin\/contenu$/, { timeout: 15_000 });
  await expect(page.getByRole("link", { name: "Article de test e2e" }).first()).toBeVisible();

  // Parser : ajout d'un synonyme.
  await page.goto("/admin/parser");
  await page.getByText("Ajouter un synonyme").click();
  const pattern = `prime e2e ${Date.now()}`;
  await page.getByLabel("Motif", { exact: true }).last().fill(pattern);
  await page.locator("#syn-code").selectOption("BONUS");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("Synonyme enregistré")).toBeVisible({ timeout: 15_000 });
  await page.goto(`/admin/parser?q=${encodeURIComponent(pattern)}`);
  await expect(page.getByRole("table", { name: "Dictionnaire de synonymes" })).toContainText(pattern);

  // Système : la page s'affiche avec les flags connus.
  await page.goto("/admin/systeme");
  await expect(page.getByRole("heading", { name: "Mode maintenance" })).toBeVisible();
  await expect(page.getByText("signup", { exact: true })).toBeVisible();
});
