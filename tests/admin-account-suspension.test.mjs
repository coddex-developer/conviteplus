import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import nextServer from "next/server.js";

const { NextRequest } = nextServer;
const requirePackage = createRequire(import.meta.url);
function loadSource(path, dependencies) {
  dependencies = { "@/shared/http/contract": contractTestDependencies(), ...dependencies };
  const source = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } });
  const mod = { exports: {} };
  Function("require", "module", "exports", outputText)(
    name => Object.hasOwn(dependencies, name) ? dependencies[name] : requirePackage(name), mod, mod.exports,
  );
  return mod.exports;
}

const accountId = "123456789012345678901234";
for (const kind of ["organizer", "guest"]) {
  test(kind + " suspension is admin-only, revokes sessions and preserves account data", async () => {
    let actor = null;
    const audits = [], revocations = [], notices = [];
    let saves = 0;
    const account = { _id: accountId, active: true, name: "Conta de teste", login: "teste@example.com",
      email: "teste@example.com", emailVerified: true, emailVerifiedAt: new Date(), save: async () => { saves++; } };
    const session = { withTransaction: async work => work(), endSession: async () => {} };
    const mongoose = { isObjectIdOrHexString: id => id === accountId, startSession: async () => session };
    const model = {
      findById: id => { assert.equal(id, accountId); return { session: async () => account }; },
      findOne: filter => { assert.deepEqual(filter, { _id: accountId, role: "organizer" }); return { session: async () => account }; },
    };
    const route = "app/api/admin/" + (kind === "guest" ? "convidados" : "organizadores") + "/[id]/route.ts";
    const { PATCH } = loadSource(route, {
      mongoose,
      "@/lib/admin-auth": { getAdminSession: async () => actor, getFreshAdminSession: async () => actor },
      "@/lib/account-access-email": { sendAccountAccessEmail: async input => { notices.push(input); return "sent"; } },
      "@/lib/audit": { recordAudit: async (entry, tx) => { assert.equal(tx, session); audits.push(entry); } },
      "@/lib/session": { revokeSubjectSessions: async (role, subject, tx) => { assert.equal(tx, session); revocations.push({ role, subject }); } },
      "@/lib/phone": { PhoneSchema: requirePackage("zod").z.string() },
      "@/models/UserDB": model, "@/models/GuestAccountDB": model,
      "@/models/OrganizationMemberDB": {}, "@/models/GiftItemDB": {}, "@/models/IndividualInvitationDB": {},
      "@/models/ParticipationRequestDB": {}, "@/models/RSVPDB": {},
    });
    const send = body => PATCH(new NextRequest("https://example.test/api/admin/account", {
      method: "PATCH", headers: { origin: "https://example.test", "content-type": "application/json" }, body: JSON.stringify(body),
    }), { params: Promise.resolve({ id: accountId }) });
    assert.equal((await send({ active: false, reason: "Violação das regras" })).status, 401);
    actor = { id: "admin" };
    assert.equal((await send({ active: false, reason: " " })).status, 400);
    assert.equal(saves, 0);
    const suspended = await send({ active: false, reason: "Violação das regras" });
    assert.equal(suspended.status, 200);
    assert.equal((await suspended.json()).active, false);
    assert.equal(account.name, "Conta de teste");
    assert.equal(account.email, "teste@example.com");
    assert.deepEqual(revocations, [{ role: kind, subject: accountId }]);
    assert.equal(audits[0].action, kind + ".suspend");
    assert.equal(audits[0].reason, "Violação das regras");
    const reactivated = await send({ active: true, reason: "Revisão concluída" });
    assert.equal(reactivated.status, 200);
    assert.equal((await reactivated.json()).active, true);
    assert.equal(audits[1].action, kind + ".reactivate");
    assert.equal(revocations.length, 1);
    assert.equal(saves, 2);
    assert.deepEqual(notices.map(n => n.active), [false, true]);
    assert.ok(notices.every(n => n.email === "teste@example.com"));
  });
}

test("guest session cannot authorize a suspended or removed account even with a valid token", async () => {
  let active = true;
  let session = { _id: "session", subjectId: accountId };
  const { getGuestSessionIdentity } = loadSource("lib/guest-auth.ts", {
    "next/headers": {},
    "@/lib/session": { readSession: async () => session },
    "@/models/GuestAccountDB": { exists: async filter => {
      assert.deepEqual(filter, { _id: accountId, active: { $ne: false } });
      return active ? { _id: accountId } : null;
    } },
  });
  const request = new NextRequest("https://example.test/convidado");
  assert.deepEqual(await getGuestSessionIdentity(request), { accountId, sessionId: "session" });
  active = false;
  assert.equal(await getGuestSessionIdentity(request), null);
  active = true;
  session = null;
  assert.equal(await getGuestSessionIdentity(request), null);
});
