import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from "node:assert/strict";
import { test, vi, afterEach } from "vitest";
import { z } from "zod";
import nextServer from "next/server.js";

const { NextRequest } = nextServer;
afterEach(()=>{
  vi.doUnmock("@/shared/http/contract");
  vi.doUnmock("mongoose");
  vi.doUnmock("@/lib/admin-auth");
  vi.doUnmock("@/lib/account-access-email");
  vi.doUnmock("@/lib/audit");
  vi.doUnmock("@/lib/session");
  vi.doUnmock("@/lib/phone");
  vi.doUnmock("@/models/UserDB");
  vi.doUnmock("@/models/GuestAccountDB");
  vi.doUnmock("@/models/OrganizationMemberDB");
  vi.doUnmock("@/models/GiftItemDB");
  vi.doUnmock("@/models/IndividualInvitationDB");
  vi.doUnmock("@/models/ParticipationRequestDB");
  vi.doUnmock("@/models/RSVPDB");
  vi.doUnmock("next/headers");
  vi.resetModules();
});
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
    const deps = {
      "@/shared/http/contract": contractTestDependencies(),
      "@/lib/admin-auth": { getAdminSession: async () => actor, getFreshAdminSession: async () => actor },
      "@/lib/account-access-email": { sendAccountAccessEmail: async input => { notices.push(input); return "sent"; } },
      "@/lib/audit": { recordAudit: async (entry, tx) => { assert.equal(tx, session); audits.push(entry); } },
      "@/lib/session": { revokeSubjectSessions: async (role, subject, tx) => { assert.equal(tx, session); revocations.push({ role, subject }); } },
      "@/lib/phone": { PhoneSchema: z.string() },
      "@/models/UserDB": model, "@/models/GuestAccountDB": model,
      "@/models/OrganizationMemberDB": {}, "@/models/GiftItemDB": {}, "@/models/IndividualInvitationDB": {},
      "@/models/ParticipationRequestDB": {}, "@/models/RSVPDB": {},
    }; 

    vi.resetModules();
    vi.doMock("@/shared/http/contract",()=>deps["@/shared/http/contract"]);
    vi.doMock("mongoose",()=>({default:mongoose}));
    vi.doMock("@/lib/admin-auth",()=>deps["@/lib/admin-auth"]);
    vi.doMock("@/lib/account-access-email",()=>deps["@/lib/account-access-email"]);
    vi.doMock("@/lib/audit",()=>deps["@/lib/audit"]);
    vi.doMock("@/lib/session",()=>deps["@/lib/session"]);
    vi.doMock("@/lib/phone",()=>deps["@/lib/phone"]);
    vi.doMock("@/models/UserDB",()=>({default:model}));
    vi.doMock("@/models/GuestAccountDB",()=>({default:model}));
    vi.doMock("@/models/OrganizationMemberDB",()=>({default:{}}));
    vi.doMock("@/models/GiftItemDB",()=>({default:{}}));
    vi.doMock("@/models/IndividualInvitationDB",()=>({default:{}}));
    vi.doMock("@/models/ParticipationRequestDB",()=>({default:{}}));
    vi.doMock("@/models/RSVPDB",()=>({default:{}}));
    const { PATCH, DELETE } = kind === "guest" ? await import("@/app/api/admin/convidados/[id]/route") : await import("@/app/api/admin/organizadores/[id]/route");
    const send = body => PATCH(new NextRequest("https://example.test/api/admin/account", {
      method: "PATCH", headers: { origin: "https://example.test", "content-type": "application/json" }, body: JSON.stringify(body),
    }), { params: Promise.resolve({ id: accountId }) });
    assert.equal((await send({ active: false, reason: "Violação das regras" })).status, 401);
    actor = { id: "admin" };
    const deletion = await DELETE(new NextRequest("https://example.test/api/admin/account", {
      method: "DELETE", headers: { origin: "https://example.test" },
    }), { params: Promise.resolve({ id: accountId }) });
    assert.equal(deletion.status, 403);
    assert.equal(saves, 0);
    assert.equal(audits.length, 0);
    assert.equal(revocations.length, 0);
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
    assert.equal(revocations.length, 2);
    assert.equal(saves, 2);
    assert.deepEqual(notices.map(n => n.active), [false, true]);
    assert.ok(notices.every(n => n.email === "teste@example.com"));
  });
}

test("guest session cannot authorize a suspended or removed account even with a valid token", async () => {
  let active = true;
  let session = { _id: "session", subjectId: accountId };
  vi.resetModules();
  vi.doMock("next/headers",()=>({cookies:()=>{throw Error("Unexpected cookie call");}}));
  vi.doMock("@/lib/session",()=>({readSession:async()=>session}));
  vi.doMock("@/models/GuestAccountDB",()=>({default:{exists:async filter=>{
    assert.deepEqual(filter, { _id: accountId, active: { $ne: false } });
    return active ? { _id: accountId } : null;
  }}}));
  const {getGuestSessionIdentity}=await import("@/lib/guest-auth");
  const request = new NextRequest("https://example.test/convidado");
  assert.deepEqual(await getGuestSessionIdentity(request), { accountId, sessionId: "session" });
  active = false;
  assert.equal(await getGuestSessionIdentity(request), null);
  active = true;
  session = null;
  assert.equal(await getGuestSessionIdentity(request), null);
});
