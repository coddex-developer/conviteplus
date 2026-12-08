import { config } from "zod/v4/core";

// Configure before client schemas initialize. Even Zod's caught Function probe
// emits a CSP violation; the runtime parser needs no dynamic code generation.
config({ jitless: true });
