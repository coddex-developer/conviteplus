import { fileURLToPath } from "node:url";

// Unit tests only. MongoDB integration and Playwright retain their runners.
export default {
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["tests/*.test.mjs"],
    passWithNoTests: false,
    reporters: ["default", "json"],
    outputFile: { json: "test-results/vitest-unit.json" },
    testTimeout: 30000,
  },
};
