import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
function load(path, deps = {}) {
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } });
  const mod = { exports: {} };
  Function("require", "module", "exports", outputText)(name => Object.hasOwn(deps, name) ? deps[name] : require(name), mod, mod.exports);
  return mod.exports;
}
test("ticket credentials are unique, canonical and stored only as hashes", () => {
  const { createTicketToken, hashTicketToken, isTicketToken } = load("lib/ticketing/token.ts");
  const tokens = Array.from({ length: 100 }, createTicketToken);
  assert.equal(new Set(tokens).size, 100);
  for (const token of tokens) {
    assert.equal(isTicketToken(token), true);
    assert.match(hashTicketToken(token), /^[0-9a-f]{64}$/);
    assert.notEqual(hashTicketToken(token), token);
    assert.equal(hashTicketToken(token), hashTicketToken(token));
  }
  for (const bad of [null, "", "x".repeat(42), "x".repeat(44), "x".repeat(43), tokens[0] + "="]) {
    assert.equal(isTicketToken(bad), false);
    assert.throws(() => hashTicketToken(bad));
  }
});
test("ticket issuing is unreachable when the experimental environment flag is off", async () => {
  const old = process.env.TICKETING_EXPERIMENTAL;
  delete process.env.TICKETING_EXPERIMENTAL;
  try {
    const unreachable = () => { throw new Error("disabled feature accessed a dependency"); };
    const { POST } = load("app/api/guest/events/[id]/ticket/route.ts", {
      "@/lib/mongodb": unreachable,
      "@/lib/guest-auth": { getGuestSessionIdentity: unreachable },
      "@/lib/ticketing/service": { issueFreeTicket: unreachable, recoverTicket: unreachable, cancelFreeTicket: unreachable },
    });
    assert.equal((await POST({}, {})).status, 404);
  } finally {
    if (old === undefined) delete process.env.TICKETING_EXPERIMENTAL;
    else process.env.TICKETING_EXPERIMENTAL = old;
  }
});
