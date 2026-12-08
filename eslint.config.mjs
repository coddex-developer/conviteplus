import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // New UI uses accessible in-app feedback, never browser alert/confirm/prompt.
  // Legacy routes migrate incrementally without disabling their existing checks.
  {
    files: ["components/ui/foundation/**/*.{ts,tsx}", "app/dev/ui/**/*.{ts,tsx}"],
    rules: {"no-alert":"error"},
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
