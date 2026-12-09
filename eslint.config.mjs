import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { featureBoundaries } from "./scripts/eslint-feature-boundaries.mjs";
import { designTokens } from "./scripts/eslint-design-tokens.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["features/**/*.{js,jsx,mjs,ts,tsx}", "shared/**/*.{js,jsx,mjs,ts,tsx}"],
    plugins: { architecture: featureBoundaries },
    rules: { "architecture/imports": "error" },
  },
  // All application controls go through shared primitives; protected invitation
  // renderers use the DOM-preserving adapters in components/ui.
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "features/**/*.{ts,tsx}", "shared/**/*.{ts,tsx}"],
    rules: {"no-alert":"error"},
  },
  {
    files: ["app/**/*.{jsx,tsx}", "components/**/*.{jsx,tsx}", "features/**/*.{jsx,tsx}", "shared/**/*.{jsx,tsx}"],
    ignores: ["components/ui/**"],
    plugins: { "design-tokens": designTokens },
    rules: {
      "design-tokens/colors": "error",
      "no-restricted-syntax": ["error", {
        selector: "JSXOpeningElement > JSXIdentifier[name=/^(button|input|select|textarea)$/]",
        message: "Use the shared components/ui control. Protected invitation DOM uses invitation-controls.",
      }],
    },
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
