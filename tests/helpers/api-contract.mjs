import { createApiContract, logApiError, apiRequestId } from "../../shared/http/contract.mjs";
import { consumeRateLimit } from "../../shared/http/rate-limit-core.mjs";

// Existing domain tests inject auth/database fakes. They still execute the real
// HTTP boundary; only the durable rate store is replaced with an in-memory store.
export function contractTestDependencies() {
  const buckets = new Map();
  const withApiContract = createApiContract({
    consumeRate: (action, subject, limit, windowSeconds) => consumeRateLimit({
      async increment(id) { const count = (buckets.get(id) ?? 0) + 1; buckets.set(id, count); return count; },
    }, { action, subject, limit, windowSeconds }),
  });
  return { withApiContract, logApiError, apiRequestId };
}
