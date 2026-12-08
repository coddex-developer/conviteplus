// Deliberately excludes MongoDB, Playwright and the legacy node:test files.
export default {
  test: {
    environment: "node",
    include: ["tests/vitest/**/*.test.mjs"],
    passWithNoTests: false,
    reporters: ["default", "json"],
    outputFile: { json: "test-results/vitest-pilot.json" },
  },
};
