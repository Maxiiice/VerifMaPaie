import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import { generate } from "otplib";

/**
 * Compte personnel promu administrateur (mot de passe gardé) : connexion par /connexion avec le code
 * TOTP, lien « Administration » dans l'application, statistiques, données, application mobile.
 */
test("mon compte administrateur : accès depuis l'application, statistiques, données, application mobile", async ({ page, request }) => {
  test.setTimeout(150_000);
  const email = `e2e-owner-${Date.now()}@example.test`;
  const password = "motdepasse2026";

  await page.goto("/inscription");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page).toHaveURL(/\/app\/bienvenue/, { timeout: 20_000 });
  await expect(page.getByRole("link", { name: "Administration" })).toHaveCount(0);

  const out = execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", "scripts/create-admin.ts", "--email", email, "--garder-mot-de-passe"], { encoding: "utf8" });
  const secret = /saisissez la clé : ([A-Z2-7]+)/.exec(out)?.[1];
  expect(secret).toBeTruthy();

  // La promotion ferme les sessions ouvertes : reconnexion par la page habituelle, avec le code.
  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  const totp = page.getByLabel("Code de vérification (6 chiffres)");
  await expect(totp).toBeVisible({ timeout: 20_000 });
  await totp.fill(await generate({ secret: secret! }));
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });

  // Lien direct vers l'administration (barre latérale ou en-tête mobile)
  await page.getByRole("link", { name: "Administration" }).first().click();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible({ timeout: 20_000 });

  await page.goto("/admin/statistiques");
  await expect(page.getByRole("heading", { name: "Statistiques" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contrats par type" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Plateformes/ })).toBeVisible();

  await page.goto("/admin/donnees/bulletins");
  await expect(page.getByRole("table", { name: "Bulletins de tous les comptes" })).toBeAttached();
  await page.getByRole("link", { name: "Contrats", exact: true }).click();
  await expect(page.getByRole("table", { name: "Contrats de tous les comptes" })).toBeAttached({ timeout: 20_000 });
  await page.getByRole("link", { name: "Imports en attente" }).click();
  await expect(page.getByRole("table", { name: "Documents d'import en attente" })).toBeAttached({ timeout: 20_000 });

  // Application mobile : version minimale iOS → mise à jour obligatoire pour une version plus ancienne.
  await page.goto("/admin/application");
  await page.getByLabel("Version minimale").first().fill("1.0.0");
  await page.getByLabel("Dernière version").first().fill("1.2.0");
  await page.getByLabel("Lien du store").first().fill("https://apps.apple.com/fr/app/exemple/id1");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Réglages de l'application enregistrés.")).toBeVisible({ timeout: 20_000 });

  const old = await (await request.get("/api/app/config", { headers: { "x-vmp-client": "ios/0.9.0" } })).json();
  expect(old).toMatchObject({ apiVersion: 1, maintenance: { enabled: false }, client: { platform: "ios", updateRequired: true, updateAvailable: true } });
  expect(old.platforms.ios.storeUrl).toContain("apps.apple.com");
  const fresh = await (await request.get("/api/app/config", { headers: { "x-vmp-client": "ios/1.2.0" } })).json();
  expect(fresh.client).toMatchObject({ updateRequired: false, updateAvailable: false });
  const web = await (await request.get("/api/app/config")).json();
  expect(web.client).toBeNull();

  // Retour à son propre espace
  await page.getByRole("link", { name: "Mon espace" }).click();
  await expect(page).toHaveURL(/\/app/, { timeout: 20_000 });

  // Remise à zéro des réglages pour les autres tests
  await page.goto("/admin/application");
  for (const field of await page.getByLabel(/Version minimale|Dernière version|Lien du store/).all()) await field.fill("");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Réglages de l'application enregistrés.")).toBeVisible({ timeout: 20_000 });
});
