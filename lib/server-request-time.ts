import { connection } from "next/server";
import { cache } from "react";

/** Clock for request-scoped server rendering. Never reuse a build-time or cross-request timestamp. */
export const requestTimeMs = cache(async (): Promise<number> => {
  await connection();
  return Date.now();
});
