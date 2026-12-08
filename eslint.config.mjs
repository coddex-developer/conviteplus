import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // All application controls go through shared primitives; protected invitation
  // renderers use the DOM-preserving adapters in components/ui.
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    rules: {"no-alert":"error"},
  },
  {
    files: ["app/**/*.{jsx,tsx}", "components/**/*.{jsx,tsx}"],
    ignores: ["components/ui/**"],
    rules: {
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
