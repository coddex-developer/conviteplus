import { fileURLToPath } from "node:url";

// Unit tests only. MongoDB integration and Playwright retain their runners.
const config = {
  resolve: {
    alias: { "@": fileURLToPath(new URL("./", import.meta.url)) },
    // Match Next's extensionless TypeScript imports when a runtime adapter and
    // its explicitly imported ESM core share a basename (for example contract).
    extensions: [".ts", ".tsx", ".mts", ".mjs", ".js", ".jsx", ".json"],
  },
  test: {
    environment: "node",
    include: ["tests/*.test.mjs"],
    passWithNoTests: false,
    reporters: ["default", "json"],
    outputFile: { json: "test-results/vitest-unit.json" },
    testTimeout: 30000,
  },
};

export default config;
