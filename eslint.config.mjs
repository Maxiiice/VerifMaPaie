import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "lib/generated/**",
    "public/sw.js",
    ".agents/**",
    ".claude/**",
    ".windsurf/**",
    "playwright-report/**",
    "test-results/**",
    // Application mobile : projets natifs générés et page hors ligne embarquée
    "mobile/**",
  ]),
]);

export default eslintConfig;
