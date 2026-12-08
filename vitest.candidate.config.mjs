// Candidate conversion runs only in the disposable migration job.
export default {
  test: {
    environment: "node",
    include: ["tests/*.test.mjs"],
    passWithNoTests: false,
    reporters: ["default", "json"],
    outputFile: { json: "test-results/vitest-candidate.json" },
    testTimeout: 30000,
  },
};
