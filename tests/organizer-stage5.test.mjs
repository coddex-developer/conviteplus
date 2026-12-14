import "next/dist/server/node-environment-baseline.js";
import assert from "node:assert/strict";
import { test } from "vitest";
import nextServer from "next/server.js";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import { organizerListHref, organizerListQuery, organizerReturnHref, literalSearch, organizerPageNumber, paginationWindow } from "../features/events/domain/organizer-list-query";
import { eventJourney } from "../features/events/domain/event-journey";
import { eventCopyFields, CopyEventInput } from "../features/events/domain/event-copy";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test", eventId = "670000000000000000000001";
const actor = { userId: "670000000000000000000002", organizationId: "670000000000000000000003" };
const query = value => ({ select() { return this; }, sort() { return this; }, limit() { return this; }, session() { return this; }, lean: async () => value, then: (resolve, reject) => Promise.resolve(value).then(resolve, reject) });

test("organizer filters survive pagination and return without open redirects", () => {
  const parsed = organizerListQuery({ q: "  Festa [2027]  ", etapa: "rascunhos", modalidade: "ingressos", arquivados: "1", antes: eventId });
  assert.equal(parsed.q, "Festa [2027]");
  const href = organizerListHref(parsed);
  assert.equal(organizerReturnHref(href), href);
  const first = new URL(organizerListHref(parsed, { before: undefined }), origin);
  assert.equal(first.searchParams.get("q"), parsed.q); assert.equal(first.searchParams.get("antes"), null);
  for (const input of ["//foreign.invalid/organizador/eventos", "https://foreign.invalid/organizador/eventos", "/organizador/eventos/../../admin", "/admin", "javascript:alert(1)"]) assert.equal(organizerReturnHref(input), "/organizador/eventos");
  assert.equal(organizerReturnHref("/organizador/eventos?retorno=https://foreign.invalid&etapa=rascunhos"), "/organizador/eventos?etapa=rascunhos");
  assert.deepEqual(organizerListQuery({ q: ["bad"], etapa: "unknown", modalidade: "admin", antes: "bad" }), { q: "", etapa: "todos", modalidade: "todos", archived: false });
  assert.equal(new RegExp(literalSearch("[a]+.*"), "i").test("[a]+.*"), true);
  assert.equal(new RegExp(literalSearch("[a]+.*"), "i").test("aaaa"), false);
});

test("next step reflects draft, active coverage, expired, archived and actual ticket lifecycle", () => {
  const base = { id: eventId, ticket: false, archived: false, ended: false, publication: "draft", detailsReady: true, coverReady: false };
  assert.match(eventJourney(base).href, /editar$/);
  assert.equal(eventJourney(base).checklist.filter(item => item.complete).length, 1);
  assert.equal(eventJourney({ ...base, publication: "expired" }).href, "/organizador/assinatura");
  assert.match(eventJourney({ ...base, publication: "published" }).href, /confirmacoes$/);
  assert.match(eventJourney({ ...base, ended: true }).description, /respostas/);
  assert.match(eventJourney({ ...base, ticket: true, ended: true }).description, /entradas registradas/);
  assert.match(eventJourney({ ...base, archived: true }).href, /#event-overview-actions$/);
  assert.match(eventJourney({ ...base, ticket: true, ticketsEnabled: true, salesClosed: true }).title, /encerradas/);
  assert.match(eventJourney({ ...base, ticket: true, cancelled: true }).title, /cancelado/);
  const paused = eventJourney({ ...base, ticket: true, ticketsEnabled: true, publication: "paused" });
  assert.equal(paused.title, "A página do evento está fora do ar"); assert.equal(paused.href, `/organizador/eventos/${eventId}/ingressos`);
});

test("copy uses a strict allowlist and requires a new schedule and nonce", () => {
  const input = CopyEventInput.parse({ eventName: "Nova edição", dateOfEvent: "2099-12-31", timeOfEvent: "19:00", nonce: "AAAAAAAA-AAAA-4AAA-8AAA-AAAAAAAAAAAA" });
  assert.equal(input.nonce, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  const copy = eventCopyFields({ image: "/images/logo.png", ticketingMode: true, ticketDescription: "Programação", published: true, billingGrant: { chargeId: "secret" }, organizationId: "foreign", tokenHash: "secret", guests: ["old guest"], allocated: 10, emailNotificationsEnabled: true, ticketEndsAt: "old", invitationPublished: { unsafe: "ignored" } }, input);
  assert.equal(copy.published, false); assert.equal(copy.emailNotificationsEnabled, false); assert.equal(copy.ticketingMode, true);
  assert.equal(copy.ticketEndsAt, null); assert.deepEqual(copy.guests, []);
  for (const key of ["billingGrant", "organizationId", "tokenHash", "allocated", "invitationPublished", "nonce"]) assert.equal(Object.hasOwn(copy, key), false);
  assert.equal(CopyEventInput.safeParse({ ...input, published: true }).success, false);
  assert.equal(CopyEventInput.safeParse({ ...input, timeOfEvent: "24:10" }).success, false);
});

test("new copy endpoint scopes the event before body parsing, checks owner for tickets and protects retries", async () => {
  let current = actor, ticket = false, owner = true, calls = 0;
  const { POST } = await importSecurityModule("app/api/organizador/eventos/[id]/duplicar/route.ts", {
    "@/shared/http/contract": contractTestDependencies(),
    "@/lib/organizer-auth": { getOrganizerScope: async () => current, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/models/EventDB": { findOne: filter => query(filter._id === eventId && filter.organizationId === actor.organizationId ? { ticketingMode: ticket } : null) },
    "@/models/OrganizationMemberDB": { exists: async () => owner },
    "@/lib/ticketing/settings": { ticketValue: async () => "true" },
    "@/lib/billing": { EventPlanLimitError: class extends Error {} },
    "@/lib/managed-event-images": { ImageOwnershipError: class extends Error {} },
    "@/features/events/server/duplicate-event": { duplicateOrganizerEvent: async (scope, id, body) => { assert.equal(scope, actor); assert.equal(id, eventId); assert.equal(body.nonce, "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"); calls++; return { id: eventId, replayed: calls > 1 }; } },
  });
  const body = { eventName: "Nova edição", dateOfEvent: "2099-12-31", timeOfEvent: "19:00", nonce: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" };
  const request = (value = body, requestOrigin = origin) => new NextRequest(`${origin}/api/organizador/eventos/${eventId}/duplicar`, { method: "POST", headers: { origin: requestOrigin, "Content-Type": "application/json" }, body: typeof value === "string" ? value : JSON.stringify(value) });
  const context = { params: Promise.resolve({ id: eventId }) };
  current = null; assert.equal((await POST(request("{"), context)).status, 401);
  current = { ...actor, organizationId: "670000000000000000000099" }; assert.equal((await POST(request("{"), context)).status, 404);
  current = actor; ticket = true; owner = false; assert.equal((await POST(request("{"), context)).status, 404);
  owner = true; assert.equal((await POST(request(body, "https://foreign.invalid"), context)).status, 403);
  assert.equal((await POST(request("x".repeat(2049)), context)).status, 413);
  assert.equal((await POST(request({ ...body, billingGrant: {} }), context)).status, 400); assert.equal(calls, 0);
  const created = await POST(request(), context); assert.equal(created.status, 201); assert.equal((await created.json()).published, false);
  assert.equal((await POST(request(), context)).status, 200); assert.equal(calls, 2);
});

test("participant CSV quotes formulas, never includes credential fields and refuses silent truncation", async () => {
  let ticket = false, rows = [{ name: " =HYPERLINK(\"bad\")", phone: "+5511999999999", status: "confirmed", companionCount: 3, childCompanionCount: 1, tokenHash: "never-export" }];
  const service = await importSecurityModule("features/events/server/participant-export.ts", {
    "@/models/EventDB": { findOne: filter => query(filter.organizationId === actor.organizationId ? { _id: eventId, ticketingMode: ticket, guests: ["Legacy; Name"] } : null) },
    "@/models/RSVPDB": { find: () => query(rows) },
    "@/models/EventTicketDB": { find: () => query([{ _id: "t1", accountId: "old", holderAccountId: "new", lotId: "l1", status: "used", checkedInAt: new Date("2026-01-01Z"), tokenHash: "never-export" }]) },
    "@/models/EventTicketLotDB": { find: filter => { assert.equal(filter.organizationId, actor.organizationId); assert.equal(filter.eventId, eventId); return query([{ _id: "l1", name: "@LOT" }]); } },
    "@/models/GuestAccountDB": { find: filter => { assert.deepEqual(filter._id.$in, ["new"]); assert.deepEqual(filter.active, { $ne: false }); return query([{ _id: "new", name: "Atual" }]); } },
    "@/models/OrganizationMemberDB": { exists: async () => true },
    "@/lib/ticketing/settings": { ticketValue: async () => "true" },
  });
  const exported = await service.organizerParticipantCsv(actor, eventId);
  assert.equal(exported.count, 2); assert.ok(exported.csv.startsWith("\uFEFF")); assert.match(exported.csv, /"' =HYPERLINK\(""bad""\)"/); assert.match(exported.csv, /"'\+5511/); assert.match(exported.csv, /"2";"1"/); assert.doesNotMatch(exported.csv, /never-export|tokenHash/);
  await assert.rejects(service.organizerParticipantCsv({ ...actor, organizationId: "foreign" }, eventId), error => error.status === 404);
  await assert.rejects(service.organizerParticipantCsv(actor, eventId, "unexpected"), error => error.status === 400);
  rows = Array.from({ length: 10001 }, () => rows[0]);
  await assert.rejects(service.organizerParticipantCsv(actor, eventId), error => error.code === "EXPORT_LIMIT" && error.status === 422);
  ticket = true;
  const issued = await service.organizerParticipantCsv(actor, eventId, "used");
  assert.equal(issued.count, 1); assert.match(issued.csv, /Atual/); assert.match(issued.csv, /"'@LOT"/); assert.doesNotMatch(issued.csv, /never-export|old/);
});

test("ticket messages select the current verified holder and suppress transfers or privacy changes before SMTP", async () => {
  let active = true, changed = false, membershipChecks = 0, billingChecks = 0, handedToSmtp = 0;
  const updates = [], locked = [];
  const accounts = [
    { _id: "holder", name: "Current holder", email: "holder@example.invalid", emailVerified: true },
    { _id: "unverified", email: "unverified@example.invalid", emailVerified: false },
    { _id: "optout", email: "optout@example.invalid", emailVerified: true, emailNotificationsEnabled: false },
  ];
  class Notification {
    constructor(row) { Object.assign(this, row); this._id = "claim"; }
    async save() { return this; }
    static async init() {}
    static exists() { return query(true); }
    static async updateOne(filter, update) { updates.push({ filter, update }); }
  }
  const service = await importSecurityModule("lib/event-broadcast.ts", {
    "@/lib/feature-flags": { featureEnabled: async () => true },
    "@/lib/ticketing/settings": { ticketValue: async () => "true" },
    "@/lib/admin-settings": { getAdminSettingsRecord: async () => ({}), getSmtpSettings: async () => ({ enabled: true }) },
    "@/lib/email-notifications": { DEFAULT_EMAIL_BUTTON_LABEL: "Abrir", DEFAULT_EMAIL_BUTTON_URL: "{{link_convite}}", VARIABLE_NAMES: ["link_convite"], buildEmailHtml: (text, link) => text + " " + link, emailBodyToHtml: value => value, isValidEmailButtonUrl: () => true },
    "@/lib/email-variables": { buildEventEmailVariables: () => ({ link_convite: "old-rsvp-link" }), resolveOrganizerIdentity: () => ({ name: "Organizer", contact: "" }), resolvePublicAppUrl: () => origin },
    "@/lib/mongodb": async () => {},
    "@/lib/db-transaction": { withDbTransaction: async work => work({}) },
    "@/lib/privacy/guard": { lockGuestForWrite: async id => { locked.push(id); return true; } },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmailBatch: async (_settings, payloads, beforeSend) => { const results = []; for (const payload of payloads) { assert.match(payload.html, new RegExp(`/ingressos/${eventId}`)); if (await beforeSend(payload)) { handedToSmtp++; results.push({ to: payload.to, status: "sent" }); } } return results; } },
    "@/lib/billing": { isEventPublicationActive: async () => { billingChecks++; return false; } },
    "@/models/EventDB": { findOne: filter => query(filter.organizationId === actor.organizationId ? { _id: eventId, ticketingMode: true, published: true, eventName: "Ticket event" } : null) },
    "@/models/EventTicketConfigDB": { exists: async () => active },
    "@/models/EventTicketDB": {
      find: filter => { assert.deepEqual(filter.status, { $in: ["issued", "used"] }); return query([{ _id: "t1", accountId: "purchaser", holderAccountId: "holder" }, { _id: "t2", accountId: "holder" }, { _id: "t3", accountId: "unverified" }, { _id: "t4", accountId: "optout" }]); },
      exists: filter => { membershipChecks++; assert.equal(filter.eventId, eventId); assert.deepEqual(filter.$or, [{ holderAccountId: "holder" }, { holderAccountId: null, accountId: "holder" }]); return query(!changed || membershipChecks % 2 === 1); },
    },
    "@/models/EmailNotificationDB": Notification,
    "@/models/GuestAccountDB": { find: () => query(accounts), exists: () => query(true) },
    "@/models/RSVPDB": { find: () => { throw Error("Ticket communication must not query RSVP"); } },
  });
  const overview = await service.getEventBroadcastOverview(eventId, actor.organizationId);
  assert.deepEqual(overview.recipients.map(row => row.id), ["t1"]);
  assert.equal(overview.excluded.unverified, 1); assert.equal(overview.excluded.optedOut, 1);
  assert.equal(overview.preview.variables.link_convite, `${origin}/ingressos/${eventId}`);
  assert.equal(await service.getEventBroadcastOverview(eventId, "foreign"), null);
  const input = { eventId, organizationId: actor.organizationId, recipientIds: ["t1", "foreign"], subject: "Aviso", message: "Veja {{link_convite}}" };
  const delivered = await service.sendEventBroadcast(input);
  assert.equal(delivered.result.sent, 1); assert.equal(handedToSmtp, 1); assert.deepEqual(locked, ["holder"]); assert.equal(billingChecks, 0);
  changed = true;
  const suppressed = await service.sendEventBroadcast(input);
  assert.equal(suppressed.result.sent, 0); assert.equal(handedToSmtp, 1);
  assert.equal(updates.at(-1).update.$set.status, "skipped"); assert.equal(updates.at(-1).update.$set.email, "");
  active = false;
  assert.equal((await service.sendEventBroadcast(input)).reason, "event_inactive");
});

test("numbered event pagination preserves filters and clamps out-of-range requests", () => {
  const q = organizerListQuery({q:"Festa", modalidade:"ingressos", arquivados:"1", pagina:"4"});
  assert.equal(q.page,4);
  assert.equal(organizerReturnHref(organizerListHref(q)),organizerListHref(q));
  assert.equal(organizerListHref(q,{page:1,before:undefined}),"/organizador/eventos?q=Festa&modalidade=ingressos&arquivados=1");
  assert.equal(organizerListQuery({pagina:"-2"}).page,undefined);
  assert.equal(organizerPageNumber(99,48),5);
  assert.equal(organizerPageNumber(3,0),1);
  assert.deepEqual(paginationWindow(5,10),[1,"gap",4,5,6,"gap",10]);
});
