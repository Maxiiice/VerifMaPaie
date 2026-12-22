import { expect, test } from "@playwright/test";
import { samplePayslipPdf } from "../../lib/payslip/sample-pdf";
import { resetRateLimit } from "./global-setup";

/** Parcours de l'application native : tout passe par /api/v1 avec un jeton, sans cookie. */
test("API mobile : inscription, contrat, pointage, relevé, bulletin, déconnexion", async ({ playwright }) => {
  await resetRateLimit();
  const api = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] } });
  const email = `api-${Date.now()}@example.test`;

  const reg = await api.post("/api/v1/auth/register", { data: { name: "Sam", email, password: "motdepasse2026", consent: true, device: { name: "iPhone de test", platform: "ios" } } });
  expect(reg.status()).toBe(201);
  const { token } = await reg.json();
  expect(token).toMatch(/^vmp_/);
  const auth = { Authorization: `Bearer ${token}` };

  expect((await api.get("/api/v1/me")).status()).toBe(401);
  const bad = await api.post("/api/v1/auth/login", { data: { email, password: "mauvais" } });
  expect(bad.status()).toBe(401);
  expect((await bad.json()).message).toBe("E-mail ou mot de passe incorrect.");

  const created = await api.post("/api/v1/contracts", {
    headers: auth,
    data: { type: "INTERIM", label: "Mission quai", employerName: "Agence Test", startDate: "2026-01-01", weeklyHours: 35 },
  });
  expect(created.status()).toBe(201);
  const contractId = (await created.json()).contract.id;

  // Poste de nuit du 12 avril 2026 avec une pause de 23:45 à 00:15 (heure de Paris)
  const sync = await api.post("/api/sync", {
    headers: auth,
    data: {
      ops: [
        {
          type: "upsertEntry",
          clientId: `api-${Date.now()}`,
          contractId,
          start: "2026-04-12T17:00:00.000Z",
          end: "2026-04-13T01:00:00.000Z",
          breakMinutes: 30,
          breaks: [{ start: "2026-04-12T21:45:00.000Z", end: "2026-04-12T22:15:00.000Z" }],
          source: "MANUAL",
        },
      ],
    },
  });
  expect(sync.status()).toBe(200);
  expect((await sync.json()).results[0].ok).toBe(true);

  const hours = await (await api.get("/api/v1/hours?mois=2026-04", { headers: auth })).json();
  expect(hours.entries).toHaveLength(1);
  expect(hours.entries[0].breaks).toHaveLength(1);
  expect(hours.contracts[0].counters.workedMinutes).toBe(450);
  expect(hours.contracts[0].days["2026-04-12"]).toBe(285);

  const pdf = await samplePayslipPdf({
    title: "BULLETIN DE PAIE",
    employer: "Agence Test",
    period: "Période du 01/04/2026 au 30/04/2026",
    rows: [{ label: "Heures normales", base: 7.5, rate: 12, amount: 90 }],
    totals: [{ label: "Salaire brut", amount: 90 }],
  });
  const up = await api.post("/api/v1/payslips", {
    headers: auth,
    multipart: { file: { name: "avril.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf) }, contractId, month: "2026-04" },
  });
  expect(up.status()).toBe(201);
  const { id } = await up.json();
  const detail = await (await api.get(`/api/v1/payslips/${id}`, { headers: auth })).json();
  expect(detail.month).toBe("2026-04");
  expect(detail.lines.some((l: { codeLabel: string }) => l.codeLabel === "Heures normales")).toBe(true);
  expect(detail.check.findings.length).toBeGreaterThan(0);
  const list = await (await api.get("/api/v1/payslips", { headers: auth })).json();
  expect(list.payslips[0]).toMatchObject({ id, month: "2026-04" });
  const report = await api.get(`/api/v1/payslips/${id}/rapport`, { headers: auth });
  expect(report.headers()["content-type"]).toBe("application/pdf");

  const me = await (await api.get("/api/v1/me", { headers: auth })).json();
  expect(me.user).toMatchObject({ email, name: "Sam", onboarded: true });
  expect(me.contracts[0].label).toBe("Mission quai");

  expect((await api.post("/api/v1/auth/logout", { headers: auth })).status()).toBe(200);
  expect((await api.get("/api/v1/me", { headers: auth })).status()).toBe(401);
  await api.dispose();
});

/** Aperçu web d'Expo (autre origine) : CORS ouvert sur l'API mobile seulement, sans cookies. */
test("API mobile : CORS limité aux routes de l'application", async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL });
  const pre = await api.fetch("/api/v1/me", { method: "OPTIONS", headers: { Origin: "http://localhost:8081", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" } });
  expect(pre.status()).toBe(204);
  expect(pre.headers()["access-control-allow-origin"]).toBe("*");
  expect(pre.headers()["access-control-allow-headers"]).toContain("Authorization");
  expect(pre.headers()["access-control-allow-credentials"]).toBeUndefined();
  const me = await api.get("/api/v1/me", { headers: { Origin: "http://localhost:8081" } });
  expect(me.status()).toBe(401);
  expect(me.headers()["access-control-allow-origin"]).toBe("*");
  const site = await api.get("/app/compte/export", { headers: { Origin: "http://localhost:8081" }, maxRedirects: 0 });
  expect(site.headers()["access-control-allow-origin"]).toBeUndefined();
  await api.dispose();
});

test("API mobile : connexion Google/Apple refuse un jeton non signé par le fournisseur", async ({ playwright }) => {
  const api = await playwright.request.newContext({ baseURL: test.info().project.use.baseURL, storageState: { cookies: [], origins: [] } });
  await resetRateLimit();
  const device = { name: "Test", platform: "ios" };
  // En-tête et contenu valides en apparence, signature inventée
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const forged = `${b64({ alg: "RS256", kid: "inconnu" })}.${b64({ iss: "https://accounts.google.com", aud: "e2e-client.apps.googleusercontent.com", sub: "1", email: "pirate@example.com", email_verified: true, iat: now, exp: now + 600 })}.${"A".repeat(342)}`;

  const google = await api.post("/api/v1/auth/oauth", { data: { provider: "google", idToken: forged, consent: true, device } });
  expect([401, 503]).toContain(google.status());
  expect(["invalid_token", "provider_unavailable"]).toContain((await google.json()).error);

  const apple = await api.post("/api/v1/auth/oauth", { data: { provider: "apple", idToken: forged, consent: true, device } });
  expect(apple.status()).toBe(503);
  expect((await apple.json()).error).toBe("not_configured");

  const bad = await api.post("/api/v1/auth/oauth", { data: { provider: "facebook", idToken: forged, device } });
  expect(bad.status()).toBe(400);
  await api.dispose();
});
