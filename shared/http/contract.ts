import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { ipAddress } from "@vercel/functions";
import { createApiContract } from "./contract.mjs";
import { rateLimit } from "./rate-limit";

export { logApiError, apiRequestId } from "./contract.mjs";
export type { ApiPolicy, BodyPolicy, ApiKind, ApiMethod } from "./contract.mjs";

export const withApiContract = createApiContract({
  consumeRate: rateLimit,
  publicSubject(request) {
    // Trust only the deployment's platform-provided address. A caller-supplied
    // forwarded header cannot create a fresh bucket on self-hosted deployments.
    const raw = process.env.VERCEL === "1" ? ipAddress(request) : undefined;
    const secret = process.env.JWT_SECRET;
    return raw && isIP(raw) && secret && Buffer.byteLength(secret) >= 32
      ? createHmac("sha256", secret).update("api-ip:" + raw).digest("hex")
      : "shared";
  },
});
