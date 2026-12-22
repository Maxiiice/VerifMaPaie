import { expect, test } from "@playwright/test";

test("pages publiques SEO, sitemap et robots", async ({ page, request }) => {
  await page.goto("/verifier-fiche-de-paie");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Vérifier sa fiche de paie, ligne par ligne");
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
  await page.goto("/calcul-heures-interim");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Calcul des heures en intérim");
  await page.goto("/faq");
  await page.getByText("Qui peut voir mes bulletins ?").click();
  await expect(page.getByText("chaque consultation par un administrateur est inscrite automatiquement")).toBeVisible();
  await page.goto("/confidentialite");
  await expect(page.getByRole("heading", { name: "Accès par un administrateur" })).toBeVisible();
  await expect(page.getByText("ils peuvent consulter toutes les données de votre compte")).toBeVisible();
  await page.goto("/mentions-legales");
  await expect(page.getByText("ne remplacent pas")).toBeVisible();

  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/verifier-fiche-de-paie");
  expect(sitemap).toContain("/calcul-heures-interim");
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
});

test("compte : export des données puis suppression", async ({ page }) => {
  const email = `rgpd-${Date.now()}@example.test`;
  const password = "motdepasse2026";
  await page.goto("/inscription");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(page).toHaveURL(/\/app\/bienvenue/, { timeout: 20_000 });
  await page.getByRole("button", { name: "Passer et aller à l'application" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Bonjour", { timeout: 20_000 });

  await page.goto("/app/compte");
  await expect(page.getByText("Aucun administrateur n'a consulté vos données.")).toBeVisible();
  const res = await page.request.get("/app/compte/export");
  expect(res.status()).toBe(200);
  const data = await res.json();
  expect(data.account.email).toBe(email);
  expect(JSON.stringify(data)).not.toContain("passwordHash");
  expect(data.administratorAccess).toEqual([]);

  const del = page.locator("form").filter({ has: page.getByRole("button", { name: "Supprimer définitivement" }) });
  await del.getByLabel("Mot de passe").fill("mauvais-mot-de-passe1");
  await del.getByLabel("Tapez SUPPRIMER").fill("SUPPRIMER");
  await del.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page.getByText("Mot de passe incorrect.")).toBeVisible();
  await del.getByLabel("Mot de passe").fill(password);
  await del.getByLabel("Tapez SUPPRIMER").fill("SUPPRIMER");
  await del.getByRole("button", { name: "Supprimer définitivement" }).click();
  await expect(page).toHaveURL(/\/\?compte=supprime/, { timeout: 20_000 });

  await page.goto("/connexion");
  await page.getByLabel("Adresse e-mail").fill(email);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page).toHaveURL(/\/connexion/);
});
