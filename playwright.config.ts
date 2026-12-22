import { defineConfig, devices } from "@playwright/test";

/**
 * Tests de bout en bout. Prérequis : base MySQL migrée (npm run db:migrate) et build (npm run build).
 * Le serveur de production est lancé automatiquement sur le port 3100.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
    // Google « configuré » avec un identifiant factice, Apple non : de quoi tester les refus de /api/v1/auth/oauth
    env: { APP_URL: `http://localhost:${PORT}`, GOOGLE_CLIENT_IDS: "e2e-client.apps.googleusercontent.com", APPLE_AUDIENCES: "" },
  },
});
