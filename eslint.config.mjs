import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypescript,
  globalIgnores([
    ".next/**",
    ".venv/**",
    "data/**",
    ".local/**",
    "dev-only/**",
    "plans/**",
    "src/lib/api-schema.ts",
    "next-env.d.ts",
  ]),
]);
