import { memoryWebhookReplay, domainEventBoundary } from "./helpers/security-protocols-vitest.mjs";
// Initialize the same Node globals as Next before importing its request/test APIs.
import "next/dist/server/node-environment-baseline.js";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test, vi, afterEach } from "vitest";
import nextServer from "next/server.js";
import { ObjectId } from "mongodb";
import { matchesLegacyIndex, processPlan } from "../scripts/migrate-identities.mjs";

const { NextRequest, NextResponse } = nextServer;
const loadPackage = createRequire(import.meta.url);

// Each load uses only the dependency doubles explicitly supplied by the case.
// Previously imported module references keep their own bindings. No source
// evaluation or manual TypeScript transpilation is required.
const modules = {
  "models/EmailNotificationDB.ts": () => import("@/models/EmailNotificationDB"),
  "lib/invitation-design.ts": () => import("@/lib/invitation-design"),
  "app/api/rsvp/[eventId]/invitation/route.ts": () => import("@/app/api/rsvp/[eventId]/invitation/route"),
  "lib/invitation-visibility.ts": () => import("@/lib/invitation-visibility"),
  "lib/timezone.ts": () => import("@/lib/timezone"),
  "lib/event-schedule.ts": () => import("@/lib/event-schedule"),
  "lib/organizer-events.ts": () => import("@/lib/organizer-events"),
  "lib/event-slug.ts": () => import("@/lib/event-slug"),
  "app/api/organizador/modelos/route.ts": () => import("@/app/api/organizador/modelos/route"),
  "app/api/rsvp/[eventId]/presentes/route.ts": () => import("@/app/api/rsvp/[eventId]/presentes/route"),
  "app/api/guest/auth/email/verify/route.ts": () => import("@/app/api/guest/auth/email/verify/route"),
  "app/api/guest/auth/google/one-tap/route.ts": () => import("@/app/api/guest/auth/google/one-tap/route"),
  "app/api/organizador/auth/route.ts": () => import("@/app/api/organizador/auth/route"),
  "lib/ticketing/same-origin.ts": () => import("@/lib/ticketing/same-origin"),
  "lib/ticketing/request-body.ts": () => import("@/lib/ticketing/request-body"),
  "lib/organizer-google.ts": () => import("@/lib/organizer-google"),
  "lib/google-profile.ts": () => import("@/lib/google-profile"),
  "lib/support-organizer-profile.ts": () => import("@/lib/support-organizer-profile"),
  "app/api/organizador/auth/codigo/route.ts": () => import("@/app/api/organizador/auth/codigo/route"),
  "models/RSVPChangeNotificationDB.ts": () => import("@/models/RSVPChangeNotificationDB"),
  "lib/session.ts": () => import("@/lib/session"),
  "lib/organizer-auth.ts": () => import("@/lib/organizer-auth"),
  "lib/event-schema.ts": () => import("@/lib/event-schema"),
  "next.config.ts": () => import("@/next.config"),
  "lib/organizer-attendance.ts": () => import("@/lib/organizer-attendance"),
  "lib/individual-invitations.ts": () => import("@/lib/individual-invitations"),
  "lib/admin-settings.ts": () => import("@/lib/admin-settings"),
  "app/api/admin/oauth/route.ts": () => import("@/app/api/admin/oauth/route"),
  "app/api/guest/auth/google/options/route.ts": () => import("@/app/api/guest/auth/google/options/route"),
  "lib/billing.ts": () => import("@/lib/billing"),
  "lib/mercado-pago.ts": () => import("@/lib/mercado-pago"),
  "lib/mercado-pago-reconciliation.ts": () => import("@/lib/mercado-pago-reconciliation"),
  "app/api/admin/mercado-pago/route.ts": () => import("@/app/api/admin/mercado-pago/route"),
  "app/api/mercado-pago/webhook/[mode]/route.ts": () => import("@/app/api/mercado-pago/webhook/[mode]/route"),
  "lib/mercado-pago-checkout.ts": () => import("@/lib/mercado-pago-checkout"),
  "app/api/organizador/checkout/route.ts": () => import("@/app/api/organizador/checkout/route"),
  "lib/checkout-return.ts": () => import("@/lib/checkout-return"),
  "lib/checkout-closure.ts": () => import("@/lib/checkout-closure"),
  "lib/guest-login.ts": () => import("@/lib/guest-login"),
  "lib/support-display.ts": () => import("@/lib/support-display"),
  "app/api/organizador/checkout/[orderId]/retorno/route.ts": () => import("@/app/api/organizador/checkout/[orderId]/retorno/route"),
  "lib/mercado-pago-payment-sync.ts": () => import("@/lib/mercado-pago-payment-sync"),
  "app/api/admin/planos/route.ts": () => import("@/app/api/admin/planos/route"),
  "app/api/atendimento/[id]/route.ts": () => import("@/app/api/atendimento/[id]/route"),
  "app/api/atendimento/tempo-real/route.ts": () => import("@/app/api/atendimento/tempo-real/route"),
  "lib/support-email.ts": () => import("@/lib/support-email"),
  "app/api/organizador/eventos/[id]/convites/route.ts": () => import("@/app/api/organizador/eventos/[id]/convites/route"),
  "app/api/cron/billing/route.ts": () => import("@/app/api/cron/billing/route"),
  "app/api/admin/pagamentos/reprocessar/route.ts": () => import("@/app/api/admin/pagamentos/reprocessar/route"),
  "app/api/organizador/conta/route.ts": () => import("@/app/api/organizador/conta/route"),
  "lib/phone.ts": () => import("@/lib/phone"),
  "app/api/event/route.ts": () => import("@/app/api/event/route"),
  "lib/event-publication-status.ts": () => import("@/lib/event-publication-status"),
  "lib/event-broadcast.ts": () => import("@/lib/event-broadcast"),
  "app/api/organizador/eventos/[id]/notificacoes/route.ts": () => import("@/app/api/organizador/eventos/[id]/notificacoes/route"),
  "lib/event-broadcast-http.ts": () => import("@/lib/event-broadcast-http"),
  "app/api/organizador/eventos/[id]/aviso/route.ts": () => import("@/app/api/organizador/eventos/[id]/aviso/route"),
  "app/api/organizador/eventos/[id]/versoes/route.ts": () => import("@/app/api/organizador/eventos/[id]/versoes/route"),
  "lib/admin-dashboard-metrics.ts": () => import("@/lib/admin-dashboard-metrics"),
  "app/api/organizador/notificacoes/route.ts": () => import("@/app/api/organizador/notificacoes/route"),
  "app/api/dashboard/notifications/route.ts": () => import("@/app/api/dashboard/notifications/route"),
  "lib/rsvp-response-email.ts": () => import("@/lib/rsvp-response-email"),
  "app/api/organizador/checkout/[orderId]/cancelar/route.ts": () => import("@/app/api/organizador/checkout/[orderId]/cancelar/route"),
  "lib/marketing-settings.ts": () => import("@/lib/marketing-settings"),
  "app/api/admin/marketing/route.ts": () => import("@/app/api/admin/marketing/route"),
  "lib/organizer-billing-version.ts": () => import("@/lib/organizer-billing-version"),
  "app/api/organizador/saldo/route.ts": () => import("@/app/api/organizador/saldo/route"),
  "lib/profile-photo.ts": () => import("@/lib/profile-photo"),
};
const registeredMocks=new Set();
function resetSourceMocks(){
  for(const name of registeredMocks)vi.doUnmock(name);
  registeredMocks.clear();
  vi.resetModules();
}
afterEach(resetSourceMocks);
async function loadSource(filename,dependencies={}){
  if (dependencies["@/lib/admin-auth"]?.getAdminSession && !dependencies["@/lib/admin-auth"].getFreshAdminSession) {
    dependencies = { ...dependencies, "@/lib/admin-auth": { ...dependencies["@/lib/admin-auth"], getFreshAdminSession: dependencies["@/lib/admin-auth"].getAdminSession } };
  }
  dependencies = { "@/shared/http/contract": contractTestDependencies(), "@/features/accounts/server/organizer-event-authorization": domainEventBoundary(dependencies), "@/lib/webhook-replay": await memoryWebhookReplay(), ...dependencies };
  resetSourceMocks();
  for(const [name,value] of Object.entries(dependencies)){
    registeredMocks.add(name);
    vi.doMock(name,()=>name.startsWith("@/models/")||name==="@/lib/mongodb"?{default:value}:value);
  }
  if(!modules[filename])throw Error("Unregistered native module: "+filename);
  return modules[filename]();
}

const owner = { userId: "507f1f77bcf86cd799439010", organizationId: "507f1f77bcf86cd799439011" };
const otherOrganization = "507f1f77bcf86cd799439012";
const ownEventId = "507f1f77bcf86cd799439013";
const otherEventId = "507f1f77bcf86cd799439014";
const legacyEventId = "507f1f77bcf86cd799439015";
const origin = "https://conviteplus.test";

test("skipped email reminders accept a missing address without accepting it for deliveries", async () => {
  const { default: EmailNotification } = await loadSource("models/EmailNotificationDB.ts", {});
  const eventId = new ObjectId();
  const skipped = new EmailNotification({ eventId, type: "confirmed_reminder", status: "skipped", email: "", dedupeKey: "fixture-skip" });
  const pending = new EmailNotification({ eventId, type: "confirmed_reminder", status: "pending", email: "", dedupeKey: "fixture-pending" });
  await skipped.validate();
  await assert.rejects(pending.validate(), (error) => Boolean(error.errors.email));
});

test("signed invitations preserve the model selected at creation and keep edited drafts private", async () => {
  const model = { template: "garden", subtitle: "Celebrar", message: "", blocks: ["schedule"] };
  const privateDraft = { ...model, template: "celebration" };
  let stored = { _id: ownEventId, invitationDraft: model, invitationVersion: 0 };
  const invitationDesign = await loadSource("lib/invitation-design.ts", {});
  const normalizedModel = invitationDesign.invitationDesignForClient(model);
  const normalizedPrivateDraft = invitationDesign.invitationDesignForClient(privateDraft);
  const { GET } = await loadSource("app/api/rsvp/[eventId]/invitation/route.ts", {
    "@/lib/invitation-visibility": await loadSource("lib/invitation-visibility.ts", {}),
    "@/lib/organizer-public-contact": { getOrganizerPublicContact: async () => null },
    "@/lib/mongodb": async () => {},
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/lib/individual-invitations": { resolveInvitation: async () => ({ kind: "legacy" }) },
    "@/lib/invitation-design": invitationDesign,
    "@/models/EventDB": { findOne: () => ({ select: () => ({ lean: async () => stored }) }) },
  });
  const load = async () => (await GET(new NextRequest(origin), { params: Promise.resolve({ eventId: ownEventId }) })).json();
  const created = await load();
  assert.deepEqual(created.invitationDesign, normalizedModel);
  assert.equal(created.invitationDraft, undefined);
  stored = { ...stored, invitationDraft: privateDraft, invitationPublished: model, invitationVersion: 1 };
  assert.deepEqual((await load()).invitationDesign, normalizedModel);
  stored = { ...stored, invitationPublished: undefined };
  assert.equal((await load()).invitationDesign, null);
  assert.notDeepEqual(normalizedPrivateDraft, normalizedModel);
});

test("invitation catalog keeps the original models and normalizes legacy designs", async () => {
  const {
    INVITATION_TEMPLATE_CATALOG,
    DEFAULT_INVITATION_DESIGN,
    invitationDesignForClient,
    invitationDesignSchema,
  } = await loadSource("lib/invitation-design.ts", {});
  const ids = INVITATION_TEMPLATE_CATALOG.map(({ id }) => id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ["onda-de-seda","retrato-em-arco","votos-editoriais","jardim-emoldurado","corte-de-festa","ingresso-da-noite","varal-de-festa","luar-de-brincar","pista-de-estrelas","album-dos-quinze","colo-de-nuvem","janela-do-quarto","primeiro-capitulo","dois-palpites","envelope-surpresa","dois-lados-da-historia","diploma-de-honra","cartaz-de-formatura","lugar-a-mesa","agenda-do-encontro","aurora-de-cristal","retrato-dividido","poster-neon","carta-dourada","memorias-polaroid","blocos-contemporaneos"]) assert.ok(ids.includes(id), id);
  const legacy = invitationDesignForClient({
    template: "classic",
    accent: "garden",
    subtitle: "Legado",
    message: "Convite antigo",
    blocks: ["message", "schedule", "venue"],
  });
  assert.ok(legacy);
  assert.equal(legacy.template, "classic");
  assert.equal(legacy.subtitle, "Legado");
  assert.deepEqual(invitationDesignSchema.parse(legacy), legacy);
  assert.equal(DEFAULT_INVITATION_DESIGN.template, "onda-de-seda");
});

test("changing an invitation model preserves custom content and settings", async () => {
  const designModule = await loadSource("lib/invitation-design.ts", {});
  const current = designModule.invitationDesignSchema.parse({
    ...designModule.DEFAULT_INVITATION_DESIGN,
    subtitle: "Save the date",
    message: "Mensagem escolhida",
    attentionMessage: "Entrada pelo portão lateral",
    photoWidth: 80,
    photoPositionX: 25,
    photoPositionY: 70,
    giftsEnabled: true,
    questions: [{ id: "food", prompt: "Restrição alimentar?", type: "text", options: [], required: true }],
  });
  const changed = designModule.designForTemplate(current, "jardim-emoldurado");
  assert.equal(changed.template, "jardim-emoldurado");
  assert.equal(changed.subtitle, current.subtitle);
  assert.equal(changed.message, current.message);
  assert.equal(changed.attentionMessage, current.attentionMessage);
  assert.equal(changed.photoWidth, 80);
  assert.equal(changed.photoPositionY, 70);
  assert.equal(changed.giftsEnabled, true);
  assert.deepEqual(changed.questions, current.questions);
});

test("event schedule blocks past dates and deadlines after the event without rejecting unchanged history", async () => {
  const timezone = await loadSource("lib/timezone.ts", {});
  const { validateEventSchedule } = await loadSource("lib/event-schedule.ts", {
    "@/lib/timezone": timezone,
  });
  const now = new Date("2026-11-30T15:00:00.000Z");

  assert.equal(validateEventSchedule({
    dateOfEvent: "2026-11-29",
    timeOfEvent: "18:00",
    rsvpDeadline: "2026-11-29T17:00:00.000Z",
  }, { now })?.field, "dateOfEvent");
  assert.equal(validateEventSchedule({
    dateOfEvent: "2026-12-10",
    timeOfEvent: "18:00",
    rsvpDeadline: "2026-12-11T12:00:00.000Z",
  }, { now })?.field, "rsvpDeadline");
  assert.equal(validateEventSchedule({
    dateOfEvent: "2026-12-10",
    timeOfEvent: "18:00",
    rsvpDeadline: "2026-11-29T17:00:00.000Z",
  }, { now })?.field, "rsvpDeadline");
  assert.equal(validateEventSchedule({
    dateOfEvent: "2026-12-10",
    timeOfEvent: "18:00",
    rsvpDeadline: "2026-12-09T20:00:00.000Z",
  }, { now }), null);

  const historical = {
    dateOfEvent: "2026-01-10",
    timeOfEvent: "18:00",
    rsvpDeadline: "2026-01-05T20:00:00.000Z",
  };
  assert.equal(validateEventSchedule(historical, {
    now,
    previous: historical,
  }), null);
});

test("Studio edits preserve gift reservations and update invitation revisions", async () => {
  const orgId = new ObjectId(owner.organizationId);
  const eventId = new ObjectId(ownEventId);
  const giftId = new ObjectId();
  const session = {};
  const event = {
    _id: eventId,
    organizationId: orgId,
    archivedAt: null,
    invitationVersion: 4,
    eventName: "Celebração original",
    dateOfEvent: "2099-07-10",
    timeOfEvent: "18:00",
    rsvpDeadline: null,
    image: "/invite-assets/casal.jpg",
    addressOfEvent: "Rua das Flores, 10",
    city: "São Paulo",
    state: "SP",
    locationUrl: "",
    allowCompanions: false,
    companionPolicy: "none",
    companionNotice: "",
    allowRsvpChanges: true,
    allowOpenList: true,
    published: true,
    set(fields) { Object.assign(this, fields); },
  };
  const gift = {
    _id: giftId,
    name: "Livro",
    quantity: 2,
    received: 0,
    reservations: [{ _id: new ObjectId() }],
  };
  const revisions = [];
  const eventUpdates = [];
  const giftUpdates = [];
  function InvitationRevision(data) {
    this.save = async () => revisions.push(data);
  }
  const EventDB = {
    findOne() {
      const query = {
        selected: false,
        select() { this.selected = true; return this; },
        session() { return this.selected ? this : Promise.resolve(event); },
        lean: async () => ({ ...event }),
      };
      return query;
    },
    updateOne: async (_filter, update) => {
      eventUpdates.push(update.$set);
      return { modifiedCount: 1 };
    },
  };
  const GiftItemDB = {
    find: () => ({ session: async () => [gift] }),
    updateOne: async (_filter, update) => { giftUpdates.push(update.$set); return { modifiedCount: 1 }; },
    deleteMany: async () => ({ deletedCount: 0 }),
    create: async () => [],
  };
  const timezone = await loadSource("lib/timezone.ts", {});
  const service = await loadSource("lib/organizer-events.ts", {
    "@/lib/event-schedule": await loadSource("lib/event-schedule.ts", { "@/lib/timezone": timezone }),
    "@/lib/timezone": timezone,
    "@/models/EventDB": EventDB,
    "@/models/GiftItemDB": GiftItemDB,
    "@/models/InvitationRevisionDB": InvitationRevision,
    "@/models/RSVPDB": {},
    "@/lib/billing": { requireEventCapacity: async () => {}, publicationGrant: async () => undefined },
    "@/lib/event-slug": await loadSource("lib/event-slug.ts", {}),
    "@/lib/audit": { recordAudit: async () => {} },
    "@/lib/db-transaction": { withDbTransaction: async (work) => work(session) },
  });
  const design = (await loadSource("lib/invitation-design.ts", {})).DEFAULT_INVITATION_DESIGN;
  const fields = {
    image: event.image,
    eventName: "Celebração atualizada",
    dateOfEvent: event.dateOfEvent,
    timeOfEvent: event.timeOfEvent,
    addressOfEvent: event.addressOfEvent,
    city: event.city,
    state: event.state,
    locationUrl: "",
    companionPolicy: "none",
    companionNotice: "",
    allowCompanions: false,
    maxCompanionsPerGuest: null,
    allowRsvpChanges: true,
    allowOpenList: true,
    rsvpDeadline: null,
  };

  await assert.rejects(
    service.updateOrganizerStudioEvent(
      { organizationId: orgId, userId: new ObjectId(owner.userId) },
      String(eventId),
      fields,
      design,
      [],
      4,
      false,
    ),
    /não pode ser removido/i,
  );

  const saved = await service.updateOrganizerStudioEvent(
    { organizationId: orgId, userId: new ObjectId(owner.userId) },
    String(eventId),
    fields,
    design,
    [{ id: String(giftId), name: "Livro", description: "", quantity: 2, url: "", image: "" }],
    4,
    true,
  );
  assert.equal(saved.version, 5);
  assert.equal(eventUpdates[0].invitationVersion, 5);
  assert.deepEqual(eventUpdates[0].invitationPublished, design);
  assert.equal(giftUpdates[0].order, 0);
  assert.equal(revisions[0].action, "publish");

  // Convite no ar: salvar sem pedir publicação ainda atualiza design publicado e dados juntos (sem edição privada pela metade).
  event.invitationVersion = 5;
  await service.updateOrganizerStudioEvent(
    { organizationId: orgId, userId: new ObjectId(owner.userId) },
    String(eventId),
    fields,
    design,
    [{ id: String(giftId), name: "Livro", description: "", quantity: 2, url: "", image: "" }],
    5,
    false,
  );
  assert.deepEqual(eventUpdates[1].invitationPublished, design);
  assert.equal(revisions[1].action, "publish");
});

test("saved invitation templates require an active monthly benefit", async () => {
  let status = "inactive";
  let saved = 0;
  const { POST } = await loadSource("app/api/organizador/modelos/route.ts", {
    "@/lib/organizador": {},
    "@/lib/organizer-auth": {
      getOrganizerScope: async () => owner,
      organizerAuthorizationError: () => NextResponse.json({ message: "unauthorized" }, { status: 401 }),
    },
    "@/lib/billing": { getBillingEntitlements: async () => ({ subscriptionStatus: status }) },
    "@/lib/invitation-design": await loadSource("lib/invitation-design.ts", {}),
    "@/models/InvitationTemplateDB": {
      findOneAndUpdate: () => ({
        select: () => ({
          lean: async () => { saved += 1; return { _id: ownEventId }; },
        }),
      }),
    },
  });
  const savedDesign = (await loadSource("lib/invitation-design.ts", {})).DEFAULT_INVITATION_DESIGN;
  const request = () => POST(new NextRequest(origin + "/api/organizador/modelos", { headers: { origin, "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify({ name: "Meu modelo", design: savedDesign }),
  }));
  assert.equal((await request()).status, 402);
  assert.equal(saved, 0);
  status = "active";
  assert.equal((await request()).status, 201);
  assert.equal(saved, 1);
});

test("gift endpoints reject a valid invitation when the organizer disabled gifts", async () => {
  let listed = false;
  const designModule = await loadSource("lib/invitation-design.ts", {});
  const { GET } = await loadSource("app/api/rsvp/[eventId]/presentes/route.ts", {
    "@/lib/db-transaction": { withDbTransaction: async work => work({ fixtureTransaction: true }) },
    "@/lib/invitation-visibility": await loadSource("lib/invitation-visibility.ts", {}),
    "@/lib/mongodb": async () => {},
    "@/lib/gift-list": { giftIdSchema: loadPackage("zod").string(), hasAvailableGift: {}, readGiftList: async () => { listed = true; return []; } },
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => null },
    "@/lib/individual-invitations": {
      resolveInvitation: async () => ({ kind: "legacy" }),
      invitationMayUseEmail: () => true,
    },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/lib/invitation-design": designModule,
    "@/models/EventDB": { findOne: () => ({ select: () => ({ lean: async () => ({
      _id: ownEventId,
      invitationPublished: { ...designModule.DEFAULT_INVITATION_DESIGN, giftsEnabled: false },
    }) }) }) },
    "@/lib/rsvp-change-notification": { recordRSVPChanges: async () => {} },
    "@/lib/gift-reservation-email": { sendGiftReservationEmail: async () => {} },
    "@/models/GiftItemDB": {},
    "@/models/GuestAccountDB": {},
    "@/models/RSVPDB": {},
  });
  const response = await GET(new NextRequest(origin, { headers: { "X-Invitation-Token": "legacy" } }), {
    params: Promise.resolve({ eventId: ownEventId }),
  });
  assert.equal(response.status, 404);
  assert.equal(listed, false);
});

test("gift reservation notifies the event owner only after a successful identified change", async () => {
  const notices = [];
  const emails = [];
  let available = true;
  let publicationActive = true;
  class BillingError extends Error {}
  let deadline = new Date(Date.now() + 3600000);
  const accountId = new ObjectId(owner.userId);
  const designModule = await loadSource("lib/invitation-design.ts", {});
  const { POST } = await loadSource("app/api/rsvp/[eventId]/presentes/route.ts", {
    "@/lib/db-transaction": { withDbTransaction: async work => work({ fixtureTransaction: true }) },
    "@/lib/invitation-visibility": await loadSource("lib/invitation-visibility.ts", {}),
    "@/lib/mongodb": async () => {},
    "@/lib/gift-list": { giftIdSchema: loadPackage("zod").z.string(), hasAvailableGift: {}, readGiftList: async () => [] },
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => ({ accountId: String(accountId) }) },
    "@/lib/individual-invitations": { resolveInvitation: async () => ({ kind: "legacy" }), invitationMayUseEmail: () => true },
    "@/lib/billing": { BillingError, isEventPublicationActive: async () => true, requireGuestCapacity: async (id, session, seats) => {
      assert.equal(id, ownEventId); assert.equal(session.fixtureTransaction, true); assert.equal(seats, 0);
      if (!publicationActive) throw new BillingError("Publicação expirada");
    } },
    "@/lib/invitation-design": designModule,
    "@/lib/rsvp-change-notification": { recordRSVPChanges: async input => notices.push(input) },
    "@/lib/gift-reservation-email": { sendGiftReservationEmail: async input => emails.push(input) },
    "@/models/EventDB": { findOne: () => ({ select: () => ({ lean: async () => ({
      organizationId: new ObjectId(owner.organizationId), rsvpDeadline: deadline,
      invitationPublished: { ...designModule.DEFAULT_INVITATION_DESIGN, giftsEnabled: true },
    }) }) }) },
    "@/models/GuestAccountDB": { updateOne: async (filter, update, options) => {
      assert.equal(filter._id, String(accountId)); assert.equal(filter.emailVerified, true); assert.deepEqual(filter.active, { $ne: false });
      assert.deepEqual(update, { $inc: { privacyGuard: 1 } }); assert.equal(options.session.fixtureTransaction, true); return { matchedCount: 1 };
    }, findOne: () => ({ select: () => ({ lean: async () => ({ _id: accountId, email: "guest@example.com", name: "Conta" }) }) }) },
    "@/models/RSVPDB": { findOne: () => ({ select: () => ({ lean: async () => ({ name: "Convidado identificado" }) }) }) },
    "@/models/GiftItemDB": { findOneAndUpdate: async (filter, update) => {
      assert.equal(filter.eventId, ownEventId);
      assert.equal(update.$push.reservations.accountId, String(accountId));
      return available ? { name: "Jogo de jantar" } : null;
    } },
  });
  const reserve = () => POST(new NextRequest(origin, {
    method: "POST", headers: { origin, "X-Invitation-Token": "legacy", "Content-Type": "application/json" },
    body: JSON.stringify({ id: ownEventId, action: "reserve" }),
  }), { params: Promise.resolve({ eventId: ownEventId }) });
  assert.equal((await reserve()).status, 200);
  assert.equal(notices[0].changes[0].field, "giftReserved");
  assert.equal(notices[0].guestName, "Convidado identificado");
  assert.equal(emails[0].giftName, "Jogo de jantar");
  publicationActive = false;
  assert.equal((await reserve()).status, 409);
  publicationActive = true;
  available = false;
  assert.equal((await reserve()).status, 409);
  deadline = new Date(Date.now() - 1000);
  assert.equal((await reserve()).status, 404);
  assert.equal(notices.length, 1);
  assert.equal(emails.length, 1);
});

test("Google One Tap refuses a credential from a foreign origin before verification", async () => {
  let verified = false;
  const { POST } = await loadSource("app/api/guest/auth/google/one-tap/route.ts", {
    "@/lib/admin-settings": { getGoogleOAuthSettings: async () => ({ enabled: true, clientId: "client", publicAppUrl: origin }) },
    "@/lib/guest-login": { safeGuestReturnTo: () => "/" },
    "@/lib/google-profile": { googleProfilePicture: () => "" },
    "@/lib/mongodb": async () => {},
    "@/lib/session": { issueSession: async () => {} },
    "@/lib/guest-email": { sendGuestWelcomeEmail: async () => {} },
    "@/models/GuestAccountDB": { findOne: () => { verified = true; } },
  });
  const response = await POST(new NextRequest(origin + "/api/guest/auth/google/one-tap", {
    method: "POST",
    headers: { Origin: "https://foreign.example", "Content-Type": "application/json" },
    body: JSON.stringify({ credential: "x".repeat(24), next: "/" }),
  }));
  assert.equal(response.status, 403);
  assert.equal(verified, false);
});

test("email organizer login provisions a new account and organization", async () => {
  const generatedUserId = new ObjectId(owner.userId);
  const generatedOrganizationId = new ObjectId(owner.organizationId);
  class MockUser {
    _id = generatedUserId;
    role = "organizer";
    login = "new-organizer@example.com";
    name = "";
    active = true;
    emailVerifiedAt = new Date();
    async save() { return this; }
  }
  MockUser.findOne = () => ({ session: () => null });
  class MockOrganization {
    _id = generatedOrganizationId;
    name = "";
    async save() { return this; }
  }
  MockOrganization.findOne = () => ({
    sort: () => ({
      select: () => ({
        session: () => ({
          lean: async () => null,
        }),
      }),
    }),
  });
  class MockMember {
    async save() { return this; }
  }
  const { POST } = await loadSource("app/api/organizador/auth/route.ts", {
    "@/lib/ticketing/same-origin":await loadSource("lib/ticketing/same-origin.ts",{}),
    "@/lib/ticketing/request-body":await loadSource("lib/ticketing/request-body.ts",{}),
    "@/lib/auth-request-guard":{allowEmailAuth:async()=>true},
    "@/lib/notifications/triggers": { notifyUser: async () => {} },
    "@/lib/notifications/flush": { flushOutboxSoon: () => {} },
    "@/lib/shared-profile-picture": {},
    "@/lib/db-transaction": { withDbTransaction: async (work) => work({}) },
    "@/lib/guest-otp": { verifyOtp: async () => ({ ok: true }) },
    "@/lib/mongodb": async () => {},
    "@/lib/audit": { recordAudit: async () => {} },
    "@/lib/organizer-auth": { getOrganizerScope: async () => null, organizerAuthorizationError: () => NextResponse.json({ message: "unauthorized" }, { status: 401 }) },
    "@/lib/session": { issueSession: async () => {}, endSession: async () => {} },
    "@/models/UserDB": MockUser,
    "@/models/OrganizationDB": MockOrganization,
    "@/models/OrganizationMemberDB": MockMember,
  });

  const result = await POST(new NextRequest(origin + "/api/organizador/auth", {
    method: "POST",
    headers:{Origin:origin,"Content-Type":"application/json"},
    body: JSON.stringify({ email: "new-organizer@example.com", code: "123456" }),
  }));
  assert.equal(result.status, 200);
  assert.deepEqual(await result.json(), {
    authenticated: true,
    created: true,
    organizationId: owner.organizationId,
  });
});

test("Google organizer login rejects suspended accounts and third-party email claims", async () => {
  let user = { active: false, login: "owner@gmail.com" };
  const { authenticateGoogleOrganizer } = await loadSource("lib/organizer-google.ts", {
    "@/lib/audit": { recordAudit: () => assert.fail("Rejected logins must not write audit entries") },
    "@/lib/db-transaction": { withDbTransaction: (work) => work({}) },
    "@/lib/google-profile": await loadSource("lib/google-profile.ts", {}),
    "@/models/OrganizationDB": {},
    "@/models/OrganizationMemberDB": {},
    "@/models/UserDB": {
      init: async () => {},
      findOne: (filter) => ({ select: () => ({ session: async () => filter.googleSub ? null : user }) }),
    },
  });
  assert.equal(await authenticateGoogleOrganizer({ sub: "first", email: "owner@gmail.com" }), null);
  user = { active: true, login: "owner@example.com" };
  assert.equal(await authenticateGoogleOrganizer({ sub: "first", email: "owner@example.com" }), null);
});

test("Google organizer login refreshes the support profile without changing the registered name", async () => {
  const picture = "https://lh3.googleusercontent.com/profile";
  let saves = 0;
  const user = {
    _id: owner.userId, active: true, login: "owner@gmail.com", name: "Cadastro administrativo",
    googleSub: "verified-sub", emailVerifiedAt: new Date(), save: async () => { saves++; },
  };
  const googleProfile = await loadSource("lib/google-profile.ts", {});
  const { authenticateGoogleOrganizer } = await loadSource("lib/organizer-google.ts", {
    "@/lib/audit": { recordAudit: async () => {} },
    "@/lib/db-transaction": { withDbTransaction: (work) => work({}) },
    "@/lib/google-profile": googleProfile,
    "@/models/OrganizationDB": {
      findOne: () => ({ sort: () => ({ session: async () => ({ _id: owner.organizationId }) }) }),
    },
    "@/models/OrganizationMemberDB": {
      find: () => ({ select: () => ({ session: async () => [{ organizationId: owner.organizationId }] }) }),
    },
    "@/models/UserDB": {
      init: async () => {},
      findOne: () => ({ select: () => ({ session: async () => user }) }),
    },
  });
  const login = (profile) => authenticateGoogleOrganizer({ sub: user.googleSub, email: user.login, ...profile });
  assert.deepEqual(await login({ name: "  Nome do Google ", picture }), owner);
  await login({ name: "Nome do Google", picture: "https://example.com/photo" });
  assert.equal(saves, 1);
  assert.equal(user.name, "Cadastro administrativo");
  assert.equal(user.googleName, "Nome do Google");
  assert.equal(user.googlePicture, picture);

  const { getSupportOrganizerProfiles } = await loadSource("lib/support-organizer-profile.ts", {
    "@/models/GuestAccountDB": {},
    "@/lib/shared-profile-picture": { resolveProfilePictures: async (_role, users) => new Map(users.map(u=>[String(u._id),u.googlePicture])) },
    "@/lib/google-profile": googleProfile,
    "@/models/UserDB": {
      find: (filter) => {
        assert.deepEqual(filter, { _id: { $in: [owner.userId] }, role: "organizer" });
        return { select: () => ({ lean: async () => [user] }) };
      },
    },
  });
  assert.deepEqual((await getSupportOrganizerProfiles([owner.userId, owner.userId])).get(owner.userId), {
    name: "Nome do Google", picture,
  });
});

test("organizer code requests report failed delivery and keep unknown addresses generic", async () => {
  let registered = true;
  let sendCount = 0;
  const { POST } = await loadSource("app/api/organizador/auth/codigo/route.ts", {
    "@/lib/ticketing/same-origin":await loadSource("lib/ticketing/same-origin.ts",{}),
    "@/lib/ticketing/request-body":await loadSource("lib/ticketing/request-body.ts",{}),
    "@/lib/auth-request-guard":{allowEmailAuth:async()=>true},
    "@/lib/mongodb": async () => {},
    "@/models/UserDB": {
      findOne: () => ({
        select: () => ({
          lean: async () => registered ? { active: true } : null,
        }),
      }),
    },
    "@/lib/guest-otp": { requestOtp: async (email, purpose) => {
      sendCount++;
      assert.equal(email, "organizer@example.test");
      assert.equal(purpose, "organizer_login");
      return registered
        ? { ok: false, status: 502, message: "SMTP indisponível" }
        : { ok: true, expiresInSec: 600, retryAfterSec: 60 };
    } },
  });
  const request = () => new NextRequest(origin + "/codigo", { method: "POST", headers:{Origin:origin,"Content-Type":"application/json"},body: JSON.stringify({ email: "organizer@example.test" }) });
  assert.equal((await POST(request())).status, 502);
  registered = false;
  assert.equal((await POST(request())).status, 200);
  assert.equal(sendCount, 2);
});

test("migration recognizes both historical event phone indexes and rejects custom indexes", async () => {
  const eventPhone = { legacy: "eventId_1_phone_1", key: { eventId: 1, phone: 1 } };
  const ordinary = { unique: true, key: eventPhone.key };
  assert.equal(matchesLegacyIndex(ordinary, eventPhone), true);
  assert.equal(matchesLegacyIndex({ ...ordinary, sparse: true }, eventPhone), true);
  assert.equal(matchesLegacyIndex({ ...ordinary, unique: false }, eventPhone), false);
  assert.equal(matchesLegacyIndex({ ...ordinary, partialFilterExpression: { active: true } }, eventPhone), false);
  assert.equal(matchesLegacyIndex({ unique: true, key: { email: 1 } }, { legacy: "email_1", key: { email: 1 } }), false);
});

test("RSVP change notifications accept an email-verified guest without a phone", async () => {
  const { default: Notification } = await loadSource("models/RSVPChangeNotificationDB.ts", {});
  const change = { field: "status", from: "pending", to: "confirmed" };
  const notification = new Notification({ eventId: ownEventId, guestName: "Convidado", phone: "", changes: [change] });
  await notification.validate();
  assert.equal(notification.phone, "");
  assert.equal(notification.changes[0].to, "confirmed");
});

test("sessions use independent cookies, check expiration and end on the server", async () => {
  let stored;
  const db = {
    async create(data) { stored = { ...data, _id: new ObjectId() }; return stored; },
    findOne(filter) {
      return {
        select() { return this; },
        async lean() {
          if (stored?.tokenHash === filter.tokenHash && stored.role === filter.role && stored.expiresAt > filter.expiresAt.$gt) {
            return { subjectId: stored.subjectId };
          }
          return null;
        },
      };
    },
    async deleteOne(filter) {
      assert.equal(stored.tokenHash, filter.tokenHash);
      assert.equal(stored.role, filter.role);
      stored = null;
    },
  };
  const { issueSession, readSession, endSession } = await loadSource("lib/session.ts", {
    "@/lib/mongodb": async () => {},
    "@/models/SessionDB": db,
  });
  const response = NextResponse.json({});
  assert.equal(await issueSession(response, "organizer", owner.userId, owner.organizationId), stored._id);
  const cookie = response.cookies.get("conviteplus_organizer_session").value;
  assert.notEqual(cookie, stored.tokenHash);
  assert.equal(stored.organizationId, owner.organizationId);

  const request = new NextRequest(origin, { headers: { cookie: `conviteplus_organizer_session=${cookie}` } });
  assert.equal((await readSession(request.cookies, "organizer")).subjectId, owner.userId);
  const copiesCredential = new NextRequest(origin, { headers: { cookie: `conviteplus_admin_session=${cookie}` } });
  assert.equal(await readSession(copiesCredential.cookies, "admin"), null);

  const validExpiry = stored.expiresAt;
  stored.expiresAt = new Date(0);
  assert.equal(await readSession(request.cookies, "organizer"), null);
  stored.expiresAt = validExpiry;

  await endSession(request, NextResponse.json({}), "organizer");
  assert.equal(await readSession(request.cookies, "organizer"), null);
});

test("an organizer scope requires an active identity, membership and organization", async () => {
  let memberActive = true;
  const { getOrganizerScope } = await loadSource("lib/organizer-auth.ts", {
    "@/lib/session": { readSession: async () => ({ subjectId: owner.userId, organizationId: owner.organizationId }) },
    "@/models/UserDB": { exists: async (filter) => filter.active && filter.role === "organizer" },
    "@/models/OrganizationMemberDB": {
      exists: async (filter) => memberActive && filter.userId === owner.userId && filter.organizationId === owner.organizationId,
    },
    "@/models/OrganizationDB": { exists: async (filter) => filter.active && filter._id === owner.organizationId },
  });
  assert.deepEqual(await getOrganizerScope(new NextRequest(origin)), owner);
  memberActive = false;
  assert.equal(await getOrganizerScope(new NextRequest(origin)), null);
});

test("event operations enforce the organizer scope and archive once", async () => {
  const records = [
    { _id: ownEventId, organizationId: owner.organizationId, eventName: "Próprio", archivedAt: null, published: true },
    { _id: otherEventId, organizationId: otherOrganization, eventName: "Outro", archivedAt: null, published: true },
    { _id: legacyEventId, organizationId: null, eventName: "Legado", archivedAt: null, published: true },
  ];
  const entries = [];
  const transaction = {};
  const select = (filter) => records.filter((record) => {
    assert.ok(filter.organizationId);
    return record.organizationId === filter.organizationId &&
      (!filter._id || record._id === filter._id) &&
      (filter.archivedAt === undefined ||
        (filter.archivedAt === null ? record.archivedAt === null : record.archivedAt !== null));
  });
  function query(data) {
    return {
      select() { this.selected = true; return this; },
      sort() { return this; },
      limit() { return this; },
      async lean() { return data; },
      session() { return { ...this, set() {} }; },
    };
  }
  const EventDB = {
    find: (filter) => query(select(filter)),
    exists: (filter) => ({ session: async () => select(filter).some(record => filter.ticketingMode === undefined || record.ticketingMode === filter.ticketingMode) }),
    findOne(filter) {
      const record = select(filter)[0] ?? null;
      return {
        ...query(record),
        session() {
          if (this.selected) return this;
          return record ? { ...record, set() {} } : null;
        },
      };
    },
    findOneAndUpdate(filter, fields, options) {
      assert.equal(options.session, transaction);
      const record = select(filter)[0] ?? null;
      if (record) Object.assign(record, fields.$set);
      return query(record);
    },
  };
  const service = await loadSource("lib/organizer-events.ts", {
    "@/models/EventDB": EventDB,
    "@/models/GiftItemDB": {},
    "@/models/InvitationRevisionDB": {},
    "@/models/RSVPDB": { aggregate: async () => [] },
    "@/lib/event-schedule": { validateEventSchedule: () => null },
    "@/lib/timezone": await loadSource("lib/timezone.ts", {}),
    "@/lib/billing": { requireEventCapacity: async () => {}, publicationGrant: async () => undefined },
    "@/lib/event-slug": await loadSource("lib/event-slug.ts", {}),
    "@/lib/audit": { recordAudit: async (entry, session) => { assert.equal(session, transaction); entries.push(entry); } },
    "@/lib/db-transaction": { withDbTransaction: async (work) => work(transaction) },
  });
  assert.deepEqual((await service.listOrganizerEvents(owner, { archived: false })).events.map((event) => event._id), [ownEventId]);
  for (const unavailableId of [otherEventId, legacyEventId]) {
    assert.equal(await service.getOrganizerEvent(owner, unavailableId), null);
    assert.equal(await service.updateOrganizerEvent(owner, unavailableId, { eventName: "Alteração" }), null);
    assert.equal(await service.archiveOrganizerEvent(owner, unavailableId), null);
  }

  assert.equal((await service.updateOrganizerEvent(owner, ownEventId, { eventName: "Atualizado" })).eventName, "Atualizado");
  assert.equal((await service.archiveOrganizerEvent(owner, ownEventId)).published, false);
  await service.archiveOrganizerEvent(owner, ownEventId);
  assert.deepEqual(entries.map((entry) => entry.action), ["event.update", "event.archive"]);
  assert.equal(records[1].eventName, "Outro");
  assert.equal(records[2].eventName, "Legado");
});

test("event patch keeps omitted settings and excludes ownership from input", async () => {
  const { parseEventUpdate } = await loadSource("lib/event-schema.ts", {
    "@/lib/google-maps": { isGoogleMapsUrl: () => true },
  });
  const parsed = parseEventUpdate({ eventName: "Outro título" });
  assert.deepEqual(parsed, { success: true, data: { eventName: "Outro título" } });
  assert.equal(parseEventUpdate({ organizationId: otherOrganization }).success, false);
  assert.equal(parseEventUpdate({}).success, false);
});

test("migration previews without writing and records each verified assignment once", async () => {
  const actorId = new ObjectId(owner.userId);
  const organizationId = new ObjectId(owner.organizationId);
  const eventId = new ObjectId(legacyEventId);
  const instance = {};
  const accountId = new ObjectId("507f1f77bcf86cd799439016");
  const responseId = new ObjectId("507f1f77bcf86cd799439017");
  const event = { _id: eventId, organizationId: null };
  const response = { _id: responseId, eventId, accountId: null };
  const entries = [];
  const collections = {
    userdbs: { findOne: async (query) => query._id.equals(actorId) && query.role === "admin" && query.active },
    organizationdbs: { findOne: async (query) => query._id.equals(organizationId) && query.active },
    eventdbs: {
      findOne: async (query) => query._id.equals(eventId) ? event : null,
      async updateOne(query, update, options) {
        assert.equal(options.session, instance);
        assert.equal(query.organizationId, null);
        event.organizationId = update.$set.organizationId;
        return { modifiedCount: 1 };
      },
    },
    guestaccountdbs: {
      findOne: async (query) => query._id.equals(accountId) && query.emailVerified,
    },
    rsvpdbs: {
      async findOne(query) {
        if (query.eventId) return null;
        return query._id.equals(responseId) ? response : null;
      },
      async updateOne(query, update, options) {
        assert.equal(options.session, instance);
        assert.equal(query.accountId, null);
        response.accountId = update.$set.accountId;
        return { modifiedCount: 1 };
      },
    },
    auditlogdbs: {
      async insertOne(entry, options) {
        assert.equal(options.session, instance);
        entries.push(entry);
      },
    },
  };
  const db = { collection: (name) => collections[name] };
  const plan = {
    actorId: String(actorId),
    reason: "Chamado de teste",
    eventOwners: [{ eventId: String(eventId), organizationId: String(organizationId) }],
    guestLinks: [{ collection: "rsvp", rowId: String(responseId), accountId: String(accountId) }],
  };

  assert.deepEqual(await processPlan(db, plan), { events: 1, guestLinks: 1, alreadyLinked: 0 });
  assert.equal(event.organizationId, null);
  assert.equal(entries.length, 0);
  assert.equal((await processPlan(db, plan, instance)).events, 1);
  assert.equal((await processPlan(db, plan, instance)).alreadyLinked, 2);
  assert.deepEqual(entries.map((entry) => entry.action), ["event.owner_migrate", "rsvp.account_migrate"]);
  assert.ok(response.accountId.equals(accountId));
  assert.ok(event.organizationId.equals(organizationId));
});

test("legacy links preserve queries and use the new role-specific destinations", async () => {
  const { unstable_getResponseFromNextConfig } = loadPackage("next/experimental/testing/server");
  const { default: nextConfig } = await loadSource("next.config.ts", {});
  const cases = [
    ["/login", "/admin/entrar"],
    ["/dashboard/events/507f1f77bcf86cd799439013/print?page=2", "/admin/eventos/507f1f77bcf86cd799439013/imprimir?page=2"],
    ["/dashboard/notifications/rsvp/507f1f77bcf86cd799439013", "/admin/notificacoes/historico/rsvp/507f1f77bcf86cd799439013"],
    ["/guest/login/codigo?next=%2Fguest%2Fdashboard", "/convidado/entrar/codigo?next=%2Fguest%2Fdashboard"],
    ["/guest/events/507f1f77bcf86cd799439013", "/convidado/convites/507f1f77bcf86cd799439013"],
    ["/evento/507f1f77bcf86cd799439013", "/e/507f1f77bcf86cd799439013"],
  ];
  for (const [before, after] of cases) {
    const response = await unstable_getResponseFromNextConfig({ url: origin + before, nextConfig });
    assert.equal(response.status, 307);
    assert.equal(response.headers.get("location"), origin + after);
  }
  const invitation = await unstable_getResponseFromNextConfig({ url: origin + "/convite/507f1f77bcf86cd799439013?token=fixture", nextConfig });
  assert.equal(invitation.headers.get("referrer-policy"), "no-referrer");
  assert.equal(invitation.headers.get("location"), null);
});

test("new event slugs are stable, distinct and portable", async () => {
  const { eventSlug } = await loadSource("lib/event-slug.ts", {});
  assert.equal(eventSlug("Festa de São João", ownEventId), `festa-de-sao-joao-${ownEventId}`);
  assert.notEqual(eventSlug("Festa de São João", ownEventId), eventSlug("Festa de São João", otherEventId));
  assert.equal(eventSlug("🎉", ownEventId), `evento-${ownEventId}`);
});

test("guest lists and participation decisions stop before reading rows from another organization", async () => {
  const transaction = {};
  const assertScope = (filter) => {
    assert.equal(filter._id, otherEventId);
    assert.equal(filter.organizationId, owner.organizationId);
  };
  const events = {
    findOne(filter) {
      assertScope(filter);
      return { select() { return this; }, async lean() { return null; }, async session() { return null; } };
    },
    exists(filter) {
      assertScope(filter);
      return { async session() { return null; } };
    },
  };
  const forbidden = new Proxy({}, {
    get(_target, key) {
      if (key === "__esModule") return false;
      assert.fail("An unauthorized event must stop the operation before guest data is accessed.");
    },
  });
  const attendance = await loadSource("lib/organizer-attendance.ts", {
    "@/lib/invitation-design": await loadSource("lib/invitation-design.ts", {}),
    "@/lib/billing": { requireGuestCapacity: forbidden },
    "@/models/EventDB": events,
    "@/models/RSVPDB": forbidden,
    "@/models/ParticipationRequestDB": forbidden,
    "@/lib/audit": { recordAudit: forbidden },
    "@/lib/db-transaction": { withDbTransaction: async (work) => work(transaction) },
  });

  assert.equal(await attendance.organizerGuestPage(owner, otherEventId), null);
  assert.equal(await attendance.organizerConfirmations(owner, otherEventId), null);
  assert.equal(await attendance.saveOrganizerGuest(owner, otherEventId, { name: "Teste", phone: null, status: "pending" }), null);
  assert.equal(await attendance.removeOrganizerGuest(owner, otherEventId, ownEventId), false);
  assert.equal(await attendance.setOrganizerGuestArrival(owner, otherEventId, ownEventId, true), null);
  assert.equal(await attendance.decideOrganizerRequest(owner, otherEventId, ownEventId, "approved"), "missing");
});


test("individual invitations are scoped to the event, active row and verified recipient", async () => {
  let active = true;
  let guestExists = true;
  let lookup;
  let digest;
  const guestId = "507f1f77bcf86cd799439090";
  const invitation = await loadSource("lib/individual-invitations.ts", {
    "@/lib/invitation-token": { isValidInvitationToken: (id, token) => id === ownEventId && token === "legacy-link" },
    "@/lib/mongodb": async () => {},
    "@/models/IndividualInvitationDB": {
      findOne(filter) {
        lookup = filter;
        return {
          select() { return this; },
          async lean() {
            if (!active || filter.eventId !== ownEventId || filter.tokenHash !== digest) return null;
            return { _id: "invitation", guestId, tokenHash: digest, email: "guest@example.test" };
          },
        };
      },
    },
    "@/models/RSVPDB": {
      async exists(filter) {
        assert.deepEqual(filter, { _id: guestId, eventId: ownEventId });
        return guestExists;
      },
    },
  });
  const token = invitation.individualInvitationToken();
  assert.match(token, /^i_[A-Za-z0-9_-]{43}$/);
  digest = invitation.invitationDigest(token);
  assert.notEqual(digest, token);
  assert.deepEqual(await invitation.resolveInvitation(ownEventId, "legacy-link"), { kind: "legacy" });
  await assert.doesNotReject(async () => {
    const match = await invitation.resolveInvitation(ownEventId, token);
    assert.equal(match?.kind, "individual");
    assert.equal(lookup.revokedAt, null);
    assert.ok(lookup.expiresAt.$gt instanceof Date);
    assert.equal(invitation.invitationMayUseEmail(match, " Guest@Example.test "), true);
    assert.equal(invitation.invitationMayUseEmail(match, "someone@example.test"), false);
    assert.equal(invitation.invitationMayUseEmail({ ...match, email: null, claimable: true }, "someone@example.test"), true);
    assert.equal(invitation.invitationMayUseEmail({ ...match, email: null, claimable: false }, "someone@example.test"), false);
    assert.equal(invitation.invitationMayUseEmail({ ...match, email: null, claimable: true }, ""), false);
    assert.equal(invitation.invitationMayUseEmail({ ...match, email: "guest@example.test", claimable: false }, "someone@example.test"), false);
  });
  assert.equal(await invitation.resolveInvitation(otherEventId, token), null);
  guestExists = false;
  assert.equal(await invitation.resolveInvitation(ownEventId, token), null);
  active = false;
  assert.equal(await invitation.resolveInvitation(ownEventId, token), null);
});

test("the OAuth switch updates public login availability and keeps the selected revision", async () => {
  const selectedId = ownEventId;
  const newerId = otherEventId;
  let featureAvailable = false;
  let stored = { _id: owner.userId, googleOAuthEnabled: true, googleOAuthRevisionId: selectedId };
  const revisions = [
    { _id: newerId, clientId: "newer.apps.googleusercontent.com", origin, testedAt: new Date(), revokedAt: null },
    { _id: selectedId, clientId: "selected.apps.googleusercontent.com", origin, testedAt: new Date(), revokedAt: null },
    { _id: owner.organizationId, clientId: "draft.apps.googleusercontent.com", origin, testedAt: null, revokedAt: null },
  ];
  const adminSettingsModel = {
    findOne: () => ({ select: () => ({ session: async () => stored, then: (resolve) => resolve(stored) }) }),
    updateOne: async (_filter, { $set }) => { stored = { ...stored, ...$set }; },
  };
  const revisionModel = {
    findOne: (filter) => {
      const row = revisions.find((item) => (!filter._id || item._id === filter._id) && !item.revokedAt && (!filter.testedAt || item.testedAt));
      return { sort() { return this; }, select() { return this; }, session: async () => row, then: (resolve) => resolve(row) };
    },
    updateOne: async ({ _id }, { $set }) => {
      const row = revisions.find((item) => item._id === _id && !item.revokedAt);
      if (row) Object.assign(row, $set);
      return { matchedCount: Number(Boolean(row)) };
    },
  };
  const savedSecret = process.env.SETTINGS_ENCRYPTION_KEY;
  process.env.SETTINGS_ENCRYPTION_KEY = "fixture-key-for-oauth-toggle-test-only";
  try {
    const settings = await loadSource("lib/admin-settings.ts", {
      "@/lib/mongodb": async () => {},
      "@/lib/feature-flags": { featureEnabled: async () => featureAvailable },
      "@/models/AdminSettingsDB": adminSettingsModel,
      "@/models/OAuthRevisionDB": revisionModel,
    });
    const encryptedSecret = settings.encryptAdminSecret("fixture-google-secret");
    for (const row of revisions) row.encryptedSecret = encryptedSecret;
    const audit = [];
    const { PATCH } = await loadSource("app/api/admin/oauth/route.ts", {
      "@/lib/admin-auth": { getAdminSession: async () => ({ id: owner.userId }) },
      "@/lib/admin-settings": settings,
      "@/lib/audit": { recordAudit: async (entry) => audit.push(entry.action) },
      "@/lib/db-transaction": { withDbTransaction: async (work) => work({}) },
      "@/models/AdminSettingsDB": adminSettingsModel,
      "@/models/OAuthRevisionDB": revisionModel,
      "@/models/FeatureFlagDB": { updateOne: async (_filter, { $set }) => { featureAvailable = $set.enabled; } },
    });
    const { GET } = await loadSource("app/api/guest/auth/google/options/route.ts", { "@/lib/admin-settings": settings });
    const apply = (action, id) => PATCH(new NextRequest(origin + "/api/admin/oauth", { headers: { origin, "Content-Type": "application/json" },
      method: "PATCH", body: JSON.stringify({ action, id }),
    }));
    const available = async () => {
      const response = await GET(new NextRequest(origin));
      assert.match(response.headers.get("cache-control"), /no-store/);
      return response.json();
    };

    assert.deepEqual(await available(), { enabled: false, clientId: "" });
    assert.equal((await apply("enable")).status, 200);
    assert.deepEqual(await available(), { enabled: true, clientId: "selected.apps.googleusercontent.com" });
    assert.equal((await apply("disable")).status, 200);
    assert.deepEqual(await available(), { enabled: false, clientId: "" });
    assert.equal(stored.googleOAuthRevisionId, selectedId);
    assert.equal((await apply("enable")).status, 200);
    assert.equal((await settings.getGoogleOAuthSettings()).revision, selectedId);
    assert.equal((await apply("activate", owner.organizationId)).status, 409);
    assert.equal((await apply("revoke", selectedId)).status, 200);
    assert.deepEqual(await available(), { enabled: false, clientId: "" });

    assert.equal((await apply("enable")).status, 200);
    assert.equal(stored.googleOAuthRevisionId, newerId);
    assert.equal((await apply("revoke", newerId)).status, 200);
    stored = { ...stored, googleClientId: "legacy.apps.googleusercontent.com", googleClientSecretEncrypted: encryptedSecret, publicAppUrl: origin };
    assert.equal((await apply("enable")).status, 200);
    assert.equal((await settings.getGoogleOAuthSettings()).revision, "legacy");
    assert.deepEqual(await available(), { enabled: true, clientId: "legacy.apps.googleusercontent.com" });
    assert.deepEqual(audit, ["oauth.enable", "oauth.disable", "oauth.enable", "oauth.revoke", "oauth.enable", "oauth.revoke", "oauth.enable"]);
  } finally {
    if (savedSecret === undefined) delete process.env.SETTINGS_ENCRYPTION_KEY;
    else process.env.SETTINGS_ENCRYPTION_KEY = savedSecret;
  }
});

test("event capacity is organization scoped and preserves accounts without a subscription", async () => {
  const orgId = new ObjectId(owner.organizationId);
  const scope = { organizationId: orgId };
  const session = {};
  let subscription = null;
  let count = 0;
  let knownOrganization = true;
  const billing = await loadSource("lib/billing.ts", {
    "@/lib/mercado-pago": { mercadoPagoActiveMode: () => "test" },
    "@/lib/admin-settings": { getPublicationCreditCost: async () => 1 },
    "@/models/BillingLedgerDB": { create: async () => [] },
    "@/models/CheckoutChargeDB": {
      find: () => ({ sort: () => ({ session: () => ({ lean: async () => [] }) }) }),
    },
    "@/models/EventPublicationDB": {},
    "@/models/RSVPDB": {},
    "@/models/OrganizationDB": {
      async updateOne(filter, changes, options) {
        assert.deepEqual(filter, { _id: orgId, active: true });
        assert.deepEqual(changes, { $inc: { eventQuotaGuard: 1 } });
        assert.equal(options.session, session);
        return { matchedCount: knownOrganization ? 1 : 0 };
      },
    },
    "@/models/SubscriptionDB": {
      findOne(filter) {
        assert.deepEqual(filter, scope);
        return { session: (transaction) => {
          assert.equal(transaction, session);
          return { lean: async () => subscription };
        } };
      },
    },
    "@/models/EventDB": {
      find(filter) {
        assert.equal(filter.organizationId, orgId);
        assert.equal(filter.published, false);
        return { select: () => ({ sort: () => ({ limit: () => ({ session: transaction => { assert.equal(transaction, session); return { lean: async () => [] }; } }) }) }) };
      },
      countDocuments(filter) {
        assert.equal(filter.organizationId, orgId);
        assert.equal(filter.archivedAt, null);
        return { session: async (transaction) => {
          assert.equal(transaction, session);
          return count;
        } };
      },
    },
  });
  await billing.requireEventCapacity(orgId, session);
  subscription = { maxActiveEvents: 2, expiresAt: new Date(Date.now() + 60000) };
  await billing.requireEventCapacity(orgId, session);
  count = 2;
  await billing.requireEventCapacity(orgId, session);
  subscription.expiresAt = new Date(0);
  await assert.rejects(billing.requireEventCapacity(orgId, session), error => error.code === "FREE_DRAFT_LIMIT_REACHED" && /rascunhos gratuitos/i.test(error.message));
  knownOrganization = false;
  await assert.rejects(billing.requireEventCapacity(orgId, session), /indisponível/i);
});

test("Mercado Pago rejects altered signatures and duplicate package approvals never double the credit grant", async () => {
  const { createHmac } = loadPackage("node:crypto");
  const { validMercadoPagoSignature } = await loadSource("lib/mercado-pago.ts", {});
  const secret = "secret-test";
  const timestamp = String(Date.now());
  const hash = createHmac("sha256", secret).update("id:abc;request-id:req-1;ts:" + timestamp + ";").digest("hex");
  const signature = "ts=" + timestamp + ",v1=" + hash;
  assert.equal(validMercadoPagoSignature(secret, "ABC", "req-1", signature), true);
  assert.equal(validMercadoPagoSignature(secret, "ABC", "req-2", signature), false);
  assert.equal(validMercadoPagoSignature(secret, "ABC", "req-1", signature + ",v1=" + hash), false);
  assert.equal(validMercadoPagoSignature(secret, "ABC", "req-1", signature, Number(timestamp) + 600001), true);
  assert.equal(validMercadoPagoSignature(secret, "ABC", "req-1", signature, Number(timestamp) - 600001), false);
  const seconds = String(Math.floor(Number(timestamp) / 1000));
  const secondsHash = createHmac("sha256", secret).update("id:abc;request-id:req-1;ts:" + seconds + ";").digest("hex");
  assert.equal(validMercadoPagoSignature(secret, "ABC", "req-1", "ts=" + seconds + ",v1=" + secondsHash, Number(timestamp)), true);

  const order = { _id: ownEventId, organizationId: owner.organizationId, mode: "test", kind: "package", amountCents: 14900,
    periodDays: 30, eventLimit: 3, peoplePerEvent: 100, collectorId: "345", save: async () => {} };
  const charges = new Map();
  const { reconcileCheckoutPayment, paidInterval } = await loadSource("lib/mercado-pago-reconciliation.ts", {
    "@/lib/db-transaction": { withDbTransaction: async (work) => work({}) },
    "@/lib/billing": {
      lockOrganizationBilling: async (organizationId) => organizationId === owner.organizationId,
      activateEventPublication: async () => ({ kind: "package" }),
    },
    "@/models/CheckoutOrderDB": {
      findById: () => ({ session: async () => order }),
      updateOne: async () => ({ matchedCount: 1 }),
    },
    "@/models/CheckoutChargeDB": {
      init: async () => {},
      findOne: ({ providerPaymentId }) => ({ session: () => ({ lean: async () => charges.get(providerPaymentId) }) }),
      findOneAndUpdate: async ({ providerPaymentId }, update) => charges.set(providerPaymentId, update.$set),
    },
    "@/models/SubscriptionDB": {
      findOneAndUpdate: async () => {},
      updateOne: async () => {},
      findOne: () => ({ session: () => ({ lean: async () => null }) }),
    },
    "@/models/BillingLedgerDB": { create: async () => [] },
    "@/models/EventPublicationDB": {
      updateMany: async () => {},
      findOne: () => ({ session: () => ({ lean: async () => null }) }),
      find: () => ({ session: () => ({ lean: async () => [] }) }),
    },
    "@/models/EventDB": {
      updateMany: async () => {},
      updateOne: async () => {},
    },
  });
  const approved = { id: "333", collector_id: "345", currency_id: "BRL", transaction_amount: 149,
    external_reference: ownEventId, status: "approved", date_approved: new Date("2027-01-31T10:00:00Z"), date_last_updated: new Date("2027-01-31T10:01:00Z") };
  await reconcileCheckoutPayment(ownEventId, approved);
  await reconcileCheckoutPayment(ownEventId, approved);
  await reconcileCheckoutPayment(ownEventId, { ...approved, id: "444" });
  assert.equal(charges.size, 2);
  assert.equal([...charges.values()].reduce((total, charge) => total + charge.packageCreditGrant, 0), 3);
  await reconcileCheckoutPayment(ownEventId, { ...approved, status: "refunded", date_approved: null, date_last_updated: new Date("2027-01-31T10:03:00Z") });
  await reconcileCheckoutPayment(ownEventId, approved);
  assert.equal(charges.get("333").packageCreditGrant, 0);
  assert.equal(charges.get("333").status, "refunded");
  assert.equal(charges.get("333").paidAt, approved.date_approved);
  assert.equal(paidInterval(approved.date_approved, "monthly", 30).toISOString(), "2027-02-28T10:00:00.000Z");
});

test("Mercado Pago rotates one credential at a time and revalidates the saved token safely", async () => {
  const token = "TEST-token-fixture-01";
  const secret = "webhook-secret-fixture-01";
  const signedAt = new Date("2026-05-04T12:00:00Z");
  let settings = null;
  let authenticated = true;
  let verifiedToken;
  let rejectToken = false;
  let concurrentUpdate = false;
  const audits = [];

  const matches = (filter) => settings && Object.entries(filter).every(([key, value]) => settings[key] === value);
  const { PUT, POST } = await loadSource("app/api/admin/mercado-pago/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => authenticated ? { id: owner.userId } : null },
    "@/lib/admin-settings": {
      encryptAdminSecret: (value) => "encrypted:" + value,
      decryptAdminSecret: (value) => value?.slice("encrypted:".length) ?? null,
    },
    "@/lib/audit": { recordAudit: async (entry) => audits.push(entry) },
    "@/lib/db-transaction": { withDbTransaction: async (work) => work({}) },
    "@/lib/mercado-pago": {
      ...await loadSource("lib/mercado-pago.ts", {}),
      mercadoPagoRequest: async (path, accessToken) => {
        assert.equal(path, "/users/me");
        verifiedToken = accessToken;
        if (concurrentUpdate) settings = { ...settings, webhookSecretEncrypted: "encrypted:since-last-read" };
        return rejectToken ? new Response(null, { status: 401 }) : Response.json({ id: 345, tags: ["test_user"] });
      },
    },
    "@/models/MercadoPagoSettingsDB": {
      findOne: ({ mode }) => ({ select: () => ({ lean: async () => settings?.mode === mode ? { ...settings } : null }) }),
      create: async ([fields]) => [settings = { _id: ownEventId, ...fields }],
      findOneAndUpdate: async (filter, { $set }) => matches(filter) ? (settings = { ...settings, ...$set }) : null,
      updateOne: async (filter, { $max }) => {
        if (!matches(filter)) return { matchedCount: 0 };
        settings = { ...settings, ...$max };
        return { matchedCount: 1 };
      },
    },
    "@/models/AdminSettingsDB": {
      findOneAndUpdate: async () => ({ _id: ownEventId, mercadoPagoTestMode: true }),
    },
  });
  const request = (method, fields) => new NextRequest(origin + "/api/admin/mercado-pago", { headers: { origin, "Content-Type": "application/json" },
    method, body: JSON.stringify({ mode: "test", ...fields }),
  });

  assert.equal((await PUT(request("PUT", { accessToken: token }))).status, 400);
  assert.equal(verifiedToken, undefined);
  assert.equal((await PUT(request("PUT", { mode: "production", accessToken: token, webhookSecret: secret }))).status, 422);
  assert.equal(verifiedToken, undefined);
  const saved = await PUT(request("PUT", { accessToken: token, webhookSecret: secret }));
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { saved: true });
  assert.equal(settings.collectorId, "345");
  assert.equal(settings.tokenEncrypted, "encrypted:" + token);

  settings.firstSignedWebhookAt = signedAt;
  const newToken = "TEST-token-fixture-02";
  assert.equal((await PUT(request("PUT", { accessToken: newToken }))).status, 200);
  assert.equal(settings.webhookSecretEncrypted, "encrypted:" + secret);
  assert.equal(settings.firstSignedWebhookAt, signedAt);
  assert.equal((await PUT(request("PUT", { webhookSecret: secret + "-new" }))).status, 200);
  assert.equal(verifiedToken, newToken);
  assert.equal(settings.firstSignedWebhookAt, null);

  settings.checkedAt = new Date(0);
  assert.deepEqual(await (await POST(request("POST", {}))).json(), { verified: true });
  assert.ok(settings.checkedAt > new Date(0));
  rejectToken = true;
  assert.equal((await POST(request("POST", {}))).status, 422);
  rejectToken = false;
  concurrentUpdate = true;
  assert.equal((await PUT(request("PUT", { accessToken: token }))).status, 409);
  assert.equal(settings.tokenEncrypted, "encrypted:" + newToken);
  assert.equal(audits.length, 3);
  authenticated = false;
  assert.equal((await POST(request("POST", {}))).status, 401);
});

test("Mercado Pago records a signed webhook once, tied to the signing credential", async () => {
  const secret = "fixture-webhook-secret";
  const queued = [];
  const recorded = [];
  const settings = { _id: ownEventId, tokenEncrypted: "fixture-token", webhookSecretEncrypted: secret, collectorId: "345" };
  const { POST } = await loadSource("app/api/mercado-pago/webhook/[mode]/route.ts", {
    "next/server": { NextResponse, after: (work) => queued.push(work) },
    "@/lib/mongodb": async () => {},
    "@/lib/admin-settings": { decryptAdminSecret: (value) => value },
    "@/lib/mercado-pago": {
      ...await loadSource("lib/mercado-pago.ts", {}),
      mercadoPagoRequest: async () => Response.json({ id: "123", collector_id: "999", live_mode: false }),
    },
    "@/lib/mercado-pago-reconciliation": { checkoutPayment: { parse: (value) => value } },
    "@/lib/mercado-pago-webhook-log": { startWebhookEvent: async () => "log-1", finishWebhookEvent: async () => {} },
    "@/models/MercadoPagoSettingsDB": {
      findOne: () => ({ select: () => ({ lean: async () => ({ ...settings }) }) }),
      updateOne: async (filter, { $set }) => {
        if (filter.webhookSecretEncrypted !== settings.webhookSecretEncrypted || settings.firstSignedWebhookAt) return;
        settings.firstSignedWebhookAt = $set.firstSignedWebhookAt;
        recorded.push(filter);
      },
    },
    "@/models/CheckoutOrderDB": {},
    "@/models/CheckoutChargeDB": {},
    "@/models/SubscriptionDB": {},
  });
  const { createHmac } = loadPackage("node:crypto");
  const ts = String(Date.now());
  const hash = createHmac("sha256", secret).update(`id:123;request-id:req-1;ts:${ts};`).digest("hex");
  const send = (headers = {}) => POST(new NextRequest(origin + "/api/mercado-pago/webhook/test?data.id=123", {
    method: "POST",
    headers,
    body: JSON.stringify({ type: "payment", data: { id: "123" } }),
  }), { params: Promise.resolve({ mode: "test" }) });

  assert.equal((await send()).status, 204);
  assert.equal((await send({ "x-request-id": "req-2", "x-signature": `ts=${ts},v1=${hash}` })).status, 401);
  assert.equal(queued.length, 0);

  const headers = { "x-request-id": "req-1", "x-signature": `ts=${ts},v1=${hash}` };
  assert.equal((await send(headers)).status, 204);
  assert.equal(queued.length, 1);
  await queued.shift()();
  assert.ok(settings.firstSignedWebhookAt instanceof Date);
  assert.deepEqual(recorded, [{ _id: ownEventId, collectorId: "345", webhookSecretEncrypted: secret, firstSignedWebhookAt: null }]);
  assert.equal((await send(headers)).status, 200);
  assert.equal(queued.length, 0);
});

test("checkout resolves a trusted public origin and distinguishes sandbox from test-seller credentials", async () => {
  const { mercadoPagoCheckoutOrigin } = await loadSource("lib/mercado-pago.ts", {});
  const keys = ["MERCADO_PAGO_CHECKOUT_ORIGIN", "PUBLIC_APP_URL", "VERCEL_ENV", "VERCEL_PROJECT_PRODUCTION_URL"];
  const original = new Map(keys.map((key) => [key, process.env[key]]));
  let stored;
  const { getMercadoPagoCheckout } = await loadSource("lib/mercado-pago-checkout.ts", {
    "@/lib/mercado-pago": { mercadoPagoCheckoutOrigin },
    "@/lib/admin-settings": { decryptAdminSecret: (value) => value ?? null },
    "@/models/MercadoPagoSettingsDB": {
      findOne: ({ mode }) => ({ select: () => ({ lean: async () => mode === "test" ? stored : null }) }),
    },
  });

  try {
    for (const key of keys) delete process.env[key];
    process.env.VERCEL_PROJECT_PRODUCTION_URL = "checkout.example.com";
    process.env.VERCEL_ENV = "preview";
    assert.equal(mercadoPagoCheckoutOrigin(), null);
    process.env.VERCEL_ENV = "production";
    assert.equal(mercadoPagoCheckoutOrigin(), "https://checkout.example.com");
    process.env.PUBLIC_APP_URL = "https://principal.example.com/";
    assert.equal(mercadoPagoCheckoutOrigin(), "https://principal.example.com");
    process.env.MERCADO_PAGO_CHECKOUT_ORIGIN = "https://especifico.example.com/path";
    assert.equal(mercadoPagoCheckoutOrigin(), null);
    process.env.MERCADO_PAGO_CHECKOUT_ORIGIN = "https://especifico.example.com";
    assert.equal(mercadoPagoCheckoutOrigin(), "https://especifico.example.com");
    delete process.env.MERCADO_PAGO_CHECKOUT_ORIGIN;

    stored = { collectorId: "345", testSeller: false, tokenEncrypted: "TEST-fixture" };
    let checkout = await getMercadoPagoCheckout("test");
    assert.deepEqual(checkout.availability, { monthly: false, package: true });
    assert.equal(checkout.connection.sandbox, true);

    stored = { collectorId: "345", testSeller: true, tokenEncrypted: "APP_USR-fixture" };
    checkout = await getMercadoPagoCheckout("test");
    assert.deepEqual(checkout.availability, { monthly: true, package: true });
    assert.equal(checkout.connection.origin, "https://principal.example.com");
    assert.equal(checkout.connection.sandbox, false);
    assert.deepEqual((await getMercadoPagoCheckout("production")).availability, { monthly: false, package: false });
  } finally {
    for (const [key, value] of original) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test("monthly and package orders use the checkout origin resolved for the saved test seller", async () => {
  const plan = { _id: ownEventId, name: "Plano", priceCents: 2990, maxActiveEvents: 3, peoplePerEvent: 100, periodDays: 30 };
  let kind = "monthly";
  let sandbox = false;
  let provider;
  let activeSubscription = null;
  let existingCheckout = null;
  let closureAllowed = false;
  const closureCalls = [];
  class CheckoutFixture {
    constructor(data) { Object.assign(this, { _id: ownEventId }, data); }
    async save(options) { assert.equal(options.session.fixtureTransaction, true); return this; }
    static async init() {}
    static findOne(filter) { return { lean: async () => filter.nonce ? null : existingCheckout }; }
    static async updateOne() {return {matchedCount:1};}
  }
  const { POST } = await loadSource("app/api/organizador/checkout/route.ts", {
    "@/lib/db-transaction": { withDbTransaction: async work => work({ fixtureTransaction: true }) },
    "@/models/OrganizationDB": { updateOne: async (filter, update, options) => { assert.deepEqual(filter, { _id: owner.organizationId, active: true }); assert.deepEqual(update, { $inc: { eventQuotaGuard: 1 } }); assert.equal(options.session.fixtureTransaction, true); return { matchedCount: 1 }; } },
    "@/lib/organizer-auth": { getOrganizerScope: async () => owner },
    "@/lib/mercado-pago": {
      ...await loadSource("lib/mercado-pago.ts", {}),
      mercadoPagoActiveMode: () => "test",
      mercadoPagoRequest: async (path, token, options) => {
        provider = { path, token, payload: JSON.parse(options.body) };
        return Response.json({
          id: "provider-id",
          init_point: "https://www.mercadopago.com.br/checkout",
          sandbox_init_point: "https://sandbox.mercadopago.com.br/checkout",
        });
      },
    },
    "@/lib/mercado-pago-checkout": {
      checkoutUnavailableMessage: "A contratação online está indisponível no momento.",
      getMercadoPagoCheckout: async () => ({
        connection: { origin, token: "fixture", collectorId: "345", sandbox },
        availability: { monthly: !sandbox, package: true },
      }),
    },
    "@/lib/checkout-return": {
      createCheckoutReturnToken: () => ({ token: "return-token-fixture", hash: "return-token-hash" }),
    },
    "@/lib/checkout-closure": { checkoutDeadlinePassed: order => order.paymentState==="expired" || Boolean(order.checkoutExpiresAt && order.checkoutExpiresAt.getTime()<=Date.now()), closeUnpaidCheckout: async (id,org,expiredOnly,replaceUnissued) => { closureCalls.push({id,org,expiredOnly,replaceUnissued}); if(!closureAllowed)return {closed:false,message:"Pagamento ainda em conferência."};existingCheckout=null;return {closed:true}; } },
    "@/models/CheckoutOrderDB": CheckoutFixture,
    "@/models/PlanDB": { findOne: () => ({ lean: async () => ({ ...plan, purchaseKind: kind }) }) },
    "@/models/UserDB": { updateOne: async (filter, update, options) => { assert.deepEqual(filter, { _id: owner.userId, role: "organizer", active: true }); assert.deepEqual(update, { $inc: { privacyGuard: 1 } }); assert.equal(options.session.fixtureTransaction, true); return { matchedCount: 1 }; }, findById: () => ({ select: () => ({ lean: async () => ({ role: "organizer", active: true }) }) }) },
    "@/models/EventDB": {},
    "@/models/SubscriptionDB": { findOne: () => ({ lean: async () => activeSubscription }) },
    "@/lib/billing": {},
  });
  const request = (payerEmail) => POST(new NextRequest(origin + "/api/organizador/checkout", { headers: { origin, "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify({ planId: ownEventId, nonce: "5c4273f0-9ed3-42aa-90c4-9c33aad1359f", payerEmail }),
  }));

  const previousBuyerEmail = process.env.MERCADO_PAGO_TEST_BUYER_EMAIL;
  delete process.env.MERCADO_PAGO_TEST_BUYER_EMAIL;
  assert.equal((await request()).status, 503);
  process.env.MERCADO_PAGO_TEST_BUYER_EMAIL = "comprador@example.com";
  const monthly = await request();
  assert.equal(monthly.status, 201);
  assert.equal(provider.path, "/preapproval");
  const returnUrl = origin + "/api/organizador/checkout/" + ownEventId + "/retorno?return_token=return-token-fixture";
  assert.equal(provider.payload.back_url, returnUrl);
  assert.equal(provider.payload.payer_email, "comprador@example.com");

  activeSubscription = { expiresAt: new Date(Date.now() + 86400000) };
  assert.equal((await request()).status, 409);
  activeSubscription = null;
  existingCheckout = {
    _id: otherEventId, buyerId:owner.userId, planName: "Plano anterior", kind: "monthly", amountCents: 2990,
    paymentState: "awaiting_payment", checkoutState: "ready", monthlySlot: true,
    checkoutUrl: "https://www.mercadopago.com.br/checkout", createdAt: new Date(Date.now() - 1000),
    checkoutExpiresAt: new Date(Date.now() + 60000),
  };
  const conflict = await request();
  assert.equal(conflict.status, 409);
  const pending = await conflict.json();
  assert.equal(pending.code, "CHECKOUT_ALREADY_OPEN");
  assert.equal(pending.pendingCheckout.id, otherEventId);
  assert.equal(pending.pendingCheckout.resumeUrl, existingCheckout.checkoutUrl);
  assert.deepEqual(closureCalls.at(-1),{id:otherEventId,org:owner.organizationId,expiredOnly:false,replaceUnissued:true});
  existingCheckout.checkoutExpiresAt = new Date(Date.now() - 1000);
  const expired = await (await request()).json();
  assert.equal(expired.pendingCheckout.expired, true);
  assert.equal(expired.pendingCheckout.resumeUrl, null);
  assert.equal(expired.pendingCheckout.reviewMessage,"Pagamento ainda em conferência.");
  assert.deepEqual(closureCalls.at(-1),{id:otherEventId,org:owner.organizationId,expiredOnly:false,replaceUnissued:true});
  closureAllowed=true;
  existingCheckout.checkoutExpiresAt=new Date(Date.now()+60000);
  assert.equal((await request()).status,201);
  existingCheckout={_id:otherEventId,buyerId:owner.userId,planName:"Créditos antigos",kind:"package",paymentState:"awaiting_payment",checkoutState:"ready",checkoutSlot:true,checkoutExpiresAt:new Date(Date.now()-1000)};
  kind="package";
  assert.equal((await request()).status,201);
  kind="monthly";
  existingCheckout = null;

  sandbox = true;
  assert.equal((await request()).status, 503);
  kind = "package";
  const sandboxPackage = await request();
  assert.equal(sandboxPackage.status, 201);
  assert.equal((await sandboxPackage.json()).url, "https://sandbox.mercadopago.com.br/checkout");
  assert.equal(provider.path, "/checkout/preferences");
  assert.equal(provider.payload.auto_return, "approved");
  assert.equal(provider.payload.expires, true);
  assert.ok(Date.parse(provider.payload.expiration_date_to) > Date.parse(provider.payload.expiration_date_from));
  assert.deepEqual(provider.payload.back_urls, { success: returnUrl, pending: returnUrl, failure: returnUrl });
  assert.equal(provider.payload.notification_url, origin + "/api/mercado-pago/webhook/test?source_news=webhooks");

  sandbox = false;
  const testSellerPackage = await request();
  assert.equal(testSellerPackage.status, 201);
  assert.equal((await testSellerPackage.json()).url, "https://www.mercadopago.com.br/checkout");
  if (previousBuyerEmail === undefined) delete process.env.MERCADO_PAGO_TEST_BUYER_EMAIL;
  else process.env.MERCADO_PAGO_TEST_BUYER_EMAIL = previousBuyerEmail;
});

test("checkout return reconciles the purchase and opens its status page", async () => {
  const checkout = await loadSource("lib/checkout-return.ts", {});
  const { safeOrganizerReturnTo } = await loadSource("lib/guest-login.ts", {
    "@/lib/checkout-return": checkout,
    "@/lib/support-display": await loadSource("lib/support-display.ts", {}),
  });
  let authenticated = false;
  const reconciled = [];
  const order = {
    _id: new ObjectId(ownEventId),
    organizationId: new ObjectId(owner.organizationId),
    buyerId: new ObjectId(owner.userId),
  };
  const { GET } = await loadSource("app/api/organizador/checkout/[orderId]/retorno/route.ts", {
    "@/lib/checkout-return": checkout,
    "@/lib/organizer-auth": { getOrganizerScope: async () => authenticated ? owner : null },
    "@/lib/session": { issueSession: async () => {} },
    "@/lib/mercado-pago-payment-sync": { syncMercadoPagoPayment: async (value, paymentId) => reconciled.push([value, paymentId]) },
    "@/models/CheckoutOrderDB": { findOne: () => ({ lean: async () => order }) },
    "@/models/OrganizationDB": { exists: async () => true },
    "@/models/OrganizationMemberDB": { exists: async () => true },
    "@/models/UserDB": { exists: async () => true },
  });
  const request = new NextRequest(origin + "/api/organizador/checkout/" + ownEventId + "/retorno?payment_id=12345&status=approved");
  const context = { params: Promise.resolve({ orderId: ownEventId }) };
  const signIn = new URL((await GET(request, context)).headers.get("location"));
  assert.equal(signIn.pathname, "/entrar");
  assert.equal(safeOrganizerReturnTo(signIn.searchParams.get("next")), checkout.checkoutPath(ownEventId, "12345"));
  assert.equal(safeOrganizerReturnTo("//another.example.com/organizador/checkout/" + ownEventId), "/organizador");
  authenticated = true;
  assert.equal((await GET(request, context)).headers.get("location"), origin + checkout.checkoutPath(ownEventId, "12345"));
  assert.equal(reconciled.length, 1);
  assert.equal(reconciled[0][0], order);
  assert.equal(reconciled[0][1], "12345");
});

test("payment recovery validates package and monthly payments before granting the purchase", async () => {
  const order = {
    _id: new ObjectId(ownEventId), organizationId: new ObjectId(owner.organizationId),
    kind: "package", mode: "test", collectorId: "345", currency: "BRL", amountCents: 2990,
    paymentState: "awaiting_payment", providerResourceId: "agreement-123",
  };
  const approved = {
    id: "12345", collector_id: "345", external_reference: ownEventId, live_mode: true,
    currency_id: "BRL", transaction_amount: 29.90, status: "approved",
    date_last_updated: "2026-11-29T12:03:00Z", date_approved: "2026-11-29T12:00:00Z",
  };
  const reconciliation = await loadSource("lib/mercado-pago-reconciliation.ts", {
    "@/lib/db-transaction": {}, "@/lib/billing": {}, "@/models/CheckoutOrderDB": {},
    "@/models/CheckoutChargeDB": {}, "@/models/SubscriptionDB": {}, "@/models/BillingLedgerDB": {},
    "@/models/EventPublicationDB": {}, "@/models/EventDB": {},
  });
  const checks = [];
  let requests = [];
  let belongs = false;
  let testSeller = true;
  let acquire = true;
  const { syncMercadoPagoPayment } = await loadSource("lib/mercado-pago-payment-sync.ts", {
    "@/lib/admin-settings": { decryptAdminSecret: () => "fixture" },
    "@/lib/checkout-return": await loadSource("lib/checkout-return.ts", {}),
    "@/lib/mercado-pago": {
      ...await loadSource("lib/mercado-pago.ts", {}),
      mercadoPagoRequest: async (path) => {
        requests.push(path);
        if (path.startsWith("/v1/payments/search?")) {
          assert.equal(new URL(path, origin).searchParams.get("external_reference"), ownEventId);
          return Response.json({ results: belongs ? [approved] : [{ ...approved, external_reference: otherEventId }] });
        }
        if (path === "/preapproval/agreement-123") {
          return Response.json({
            id: "agreement-123", collector_id: "345", external_reference: ownEventId, status: "authorized", last_modified: approved.date_last_updated,
            auto_recurring: { frequency: 1, frequency_type: "months", currency_id: "BRL", transaction_amount: 29.90 },
          });
        }
        if (path.startsWith("/authorized_payments/search?")) {
          assert.equal(new URL(path, origin).searchParams.get("preapproval_id"), "agreement-123");
          return Response.json({ results: [{ id: "invoice-1", preapproval_id: belongs ? "agreement-123" : "another-agreement", payment: { id: approved.id } }] });
        }
        return Response.json({ ...approved, external_reference: order.kind === "monthly" || belongs ? approved.external_reference : otherEventId });
      },
    },
    "@/lib/mercado-pago-reconciliation": {
      ...reconciliation,
      reconcileCheckoutPayment: async (id, payment) => checks.push([id, payment.id]),
    },
    "@/models/CheckoutOrderDB": {
      updateOne: async (filter) => {
        assert.equal(filter.organizationId, order.organizationId);
        return { matchedCount: Number(acquire) };
      },
    },
    "@/models/MercadoPagoSettingsDB": {
      findOne: () => ({ select: () => ({ lean: async () => ({ collectorId: "345", testSeller, tokenEncrypted: "test" }) }) }),
    },
  });

  assert.equal(await syncMercadoPagoPayment(order, approved.id), false);
  assert.equal(checks.length, 0);
  belongs = true;
  assert.equal(await syncMercadoPagoPayment(order, approved.id), true);
  assert.deepEqual(checks.pop(), [ownEventId, approved.id]);
  testSeller = false;
  assert.equal(await syncMercadoPagoPayment(order), false);
  testSeller = true;
  assert.equal(await syncMercadoPagoPayment(order), true);
  checks.pop();
  acquire = false;
  requests = [];
  assert.equal(await syncMercadoPagoPayment(order), false);
  assert.deepEqual(requests, []);

  acquire = true;
  order.kind = "monthly";
  belongs = false;
  assert.equal(await syncMercadoPagoPayment(order, approved.id), false);
  belongs = true;
  assert.equal(await syncMercadoPagoPayment(order, approved.id), true);
  assert.deepEqual(checks, [[ownEventId, approved.id]]);
});

test("reconciling the same monthly charge again keeps the original coverage date", async () => {
  const order = {
    _id: ownEventId, organizationId: owner.organizationId, buyerId: owner.userId, planId: otherEventId,
    kind: "monthly", mode: "test", planName: "Mensal", amountCents: 2990, collectorId: "345",
    eventLimit: 5, peoplePerEvent: 100, periodDays: 30, providerResourceId: "agreement-123",
  };
  let charge;
  let subscription;
  let renewals = 0;
  const { reconcileCheckoutPayment } = await loadSource("lib/mercado-pago-reconciliation.ts", {
    "@/lib/db-transaction": { withDbTransaction: async (work) => work({}) },
    "@/lib/billing": { lockOrganizationBilling: async () => true },
    "@/models/CheckoutOrderDB": { findById: () => ({ session: async () => order }), updateOne: async () => {} },
    "@/models/CheckoutChargeDB": {
      init: async () => {},
      findOne: () => ({ session: () => ({ lean: async () => charge }) }),
      findOneAndUpdate: async (_filter, { $set }) => { charge = $set; },
    },
    "@/models/SubscriptionDB": {
      findOne: () => ({ session: () => ({ lean: async () => subscription }) }),
      findOneAndUpdate: async (_filter, { $set }) => { subscription = $set; renewals++; },
    },
    "@/models/BillingLedgerDB": { create: async () => [] },
    "@/models/EventPublicationDB": {},
    "@/models/EventDB": {},
  });
  const payment = {
    id: "123", collector_id: "345", currency_id: "BRL", transaction_amount: 29.90, status: "approved",
    date_approved: new Date("2026-11-29T12:00:00Z"), date_last_updated: new Date("2026-11-29T12:00:00Z"),
  };
  await reconcileCheckoutPayment(ownEventId, payment);
  assert.equal(subscription.expiresAt.toISOString(), "2026-12-29T12:00:00.000Z");
  await reconcileCheckoutPayment(ownEventId, payment);
  await reconcileCheckoutPayment(ownEventId, { ...payment, date_last_updated: new Date("2026-11-29T12:03:00Z") });
  assert.equal(renewals, 1);
  assert.equal(subscription.expiresAt.toISOString(), "2026-12-29T12:00:00.000Z");
});

test("admin plan edits validate the offer and preserve its current availability", async () => {
  const id = new ObjectId(ownEventId);
  const session = {};
  const audits = [];
  const plan = { _id: id, name: "Pacote", available: false, purchaseKind: "package", peoplePerEvent: 80, deletedAt: null };
  let admin = true;
  const { POST } = await loadSource("app/api/admin/planos/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => admin ? { id: owner.userId } : null },
    "@/lib/audit": { recordAudit: async (entry, tx) => { assert.equal(tx, session); audits.push(entry); } },
    "@/lib/db-transaction": { withDbTransaction: async (work) => work(session) },
    "@/models/PlanDB": {
      findOneAndUpdate: async (filter, update, options) => {
        assert.equal(options.session, session);
        if (filter._id !== String(id) || plan.deletedAt || (filter.purchaseKind && filter.purchaseKind !== plan.purchaseKind)) return null;
        Object.assign(plan, update.$set);
        for (const field of Object.keys(update.$unset ?? {})) delete plan[field];
        return plan;
      },
    },
  });
  const request = (fields) => POST(new NextRequest(origin + "/api/admin/planos", { headers: { origin, "Content-Type": "application/json" },
    method: "POST",
    body: JSON.stringify({
      action: "update", id: String(id), name: "Pacote renovado", description: "Oferta atualizada",
      priceCents: 14990, periodDays: 30, maxActiveEvents: 4, purchaseKind: "package",
      peoplePerEvent: 125, creditValidityDays: 120, publicationPeriodDays: 45, ...fields,
    }),
  }));

  assert.equal((await request({ priceCents: 0 })).status, 400);
  assert.equal((await request({ purchaseKind: "package", maxActiveEvents: null })).status, 400);
  assert.equal((await request({ purchaseKind: "monthly", maxActiveEvents: null })).status, 404);
  assert.equal((await request({ id: otherEventId })).status, 404);
  assert.equal((await request({})).status, 200);
  assert.equal(plan.name, "Pacote renovado");
  assert.equal(plan.priceCents, 14990);
  assert.equal(plan.creditValidityDays, null);
  assert.equal(plan.publicationPeriodDays, 45);
  assert.equal(plan.available, false);

  assert.equal((await request({ purchaseKind: "manual", peoplePerEvent: undefined, periodDays: 90 })).status, 404);
  const action = (body) => POST(new NextRequest(origin + "/api/admin/planos", { headers: { origin, "Content-Type": "application/json" }, method: "POST", body: JSON.stringify({ id: String(id), ...body }) }));
  assert.equal((await action({ action: "delete" })).status, 200);
  assert.ok(plan.deletedAt instanceof Date);
  assert.equal(plan.available, false);
  assert.equal((await action({ action: "availability", available: true })).status, 404);
  assert.deepEqual(audits.map((entry) => entry.action), ["plan.update", "plan.delete"]);
  admin = false;
  assert.equal((await request({})).status, 401);
});

test("support conversations expire after two minutes, preserve history and notify only on a new message", async () => {
  const support = await loadSource("lib/support-display.ts", {});
  const requester = { role: "organizer", id: owner.userId, scope: {
    requesterRole: "organizer", requesterId: owner.userId, organizationId: owner.organizationId,
  } };
  const ticket = {
    _id: ownEventId, ...requester.scope, subject: "Ajuda com meu evento",
    message: "Preciso de ajuda para publicar meu evento.", answer: "Resposta anterior",
    status: "open", createdAt: new Date(), chatExpiresAt: new Date(Date.now() - 1),
  };
  const entries = [];
  const emails = [];
  const jobs = [];
  const audits = [];
  let otherViewer = false;
  const query = (value) => ({ session: async () => value, sort() { return this; }, limit() { return this; }, lean: async () => value });
  function matches(filter) {
    return filter._id === ticket._id &&
      (!filter.requesterId || (filter.requesterId === ticket.requesterId && filter.organizationId === ticket.organizationId));
  }
  const { GET, POST, PATCH } = await loadSource("app/api/atendimento/[id]/route.ts", {
    "next/server": { NextResponse, after: (work) => jobs.push(work) },
    "@/lib/audit": { recordAudit: async ({ action }) => audits.push(action) },
    "@/lib/db-transaction": { withDbTransaction: async (work) => work({}) },
    "@/lib/support-auth": {
      getSupportViewer: async (_request, role) => role === "admin" ? { role, id: owner.userId }
        : otherViewer ? { ...requester, scope: { ...requester.scope, organizationId: otherOrganization } } : requester,
    },
    "@/lib/support-display": support,
    "@/lib/support-email": { sendSupportEmail: async (_row, kind) => emails.push(kind) },
    "@/lib/notification-center/flush": { flushNotificationDeliveriesSoon: () => {} },
    "@/lib/support-organizer-profile": {
      getSupportOrganizerProfiles: async () => new Map([[requester.id, {
        name: "John Doe", picture: "https://lh3.googleusercontent.com/profile",
      }]]),
    },
    "@/models/SupportMessageDB": {
      init: async () => {},
      exists: (key) => query(entries.find((row) => Object.entries(key).every(([field, value]) => row[field] === value))),
      create: async ([fields]) => entries.push({ _id: String(entries.length + 1), ...fields }),
      find: () => query(entries.toReversed()),
    },
    "@/models/SupportTicketDB": {
      findOne: (filter) => query(matches(filter) ? ticket : null),
      exists: (filter) => query(matches(filter) ? ticket : null),
      findOneAndUpdate: async (filter, { $set }) => {
        if (!matches(filter) || filter.status?.$ne === ticket.status) return null;
        if (filter.chatExpiresAt?.$gt && !(ticket.chatExpiresAt > filter.chatExpiresAt.$gt)) return null;
        if (filter.$or && ticket.chatExpiresAt && ticket.chatExpiresAt > new Date()) return null;
        return Object.assign(ticket, $set);
      },
      updateOne: async (filter, { $set }) => {
        if (matches(filter) && Number(filter.lastAdminMessageAt) === Number(ticket.lastAdminMessageAt)) Object.assign(ticket, $set);
      },
    },
  });
  const context = { params: Promise.resolve({ id: ownEventId }) };
  const request = (role, method, body) => new NextRequest(origin + "/api/atendimento/" + ownEventId + "?role=" + role, { headers: { origin, "Content-Type": "application/json" },
    method, ...(body && { body: JSON.stringify(body) }),
  });
  const message = { text: "Consegui localizar o chamado.", requestId: "5c4273f0-9ed3-42aa-90c4-9c33aad1359f" };

  otherViewer = true;
  assert.equal((await GET(request("organizer", "GET"), context)).status, 404);
  assert.equal((await POST(request("organizer", "POST", message), context)).status, 404);
  otherViewer = false;
  assert.equal((await POST(request("admin", "POST", message), context)).status, 409);
  assert.equal(entries.length, 0);
  assert.equal((await PATCH(request("admin", "PATCH", { action: "reopen" }), context)).status, 200);
  assert.equal((await POST(request("admin", "POST", message), context)).status, 201);
  assert.equal(ticket.chatExpiresAt - ticket.lastAdminMessageAt, 120_000);
  assert.equal(ticket.requesterUnread, true);
  assert.equal((await POST(request("admin", "POST", message), context)).status, 200);
  assert.equal(entries.length, 1);
  assert.equal(jobs.length, 1);
  await jobs[0]();
  assert.deepEqual(emails, ["admin_message"]);

  const view = await (await GET(request("organizer", "GET"), context)).json();
  const adminView = await (await GET(request("admin", "GET"), context)).json();
  assert.equal(adminView.name, "John Doe");
  assert.equal(adminView.picture, "https://lh3.googleusercontent.com/profile");
  assert.equal(view.picture, null);
  assert.deepEqual(view.messages.map((row) => row.text), [ticket.message, ticket.answer, message.text]);
  await PATCH(request("organizer", "PATCH", { action: "read", at: new Date(0).toISOString() }), context);
  assert.equal(ticket.requesterUnread, true);
  await PATCH(request("organizer", "PATCH", { action: "read", at: view.unreadAt }), context);
  assert.equal(ticket.requesterUnread, false);
  assert.equal((await PATCH(request("organizer", "PATCH", { action: "resolve" }), context)).status, 403);
  assert.equal((await PATCH(request("admin", "PATCH", { action: "resolve" }), context)).status, 200);
  assert.equal((await PATCH(request("organizer", "PATCH", { action: "reopen" }), context)).status, 409);
  assert.deepEqual(audits, ["support.reopen", "support.reply", "support.resolve"]);

  const adminLink = new URL(support.supportEmailPath("admin", ownEventId), origin);
  assert.equal(support.supportReturnTo("admin", adminLink.searchParams.get("next")), "/admin/suporte?chamado=" + ownEventId);
  assert.equal(support.supportReturnTo("admin", "//example.org"), "/admin");
});

test("support WebSockets authorize the viewer and only signal ticket changes for their scope", async () => {
  const { EventEmitter } = loadPackage("node:events");
  const viewer = {
    role: "organizer", id: owner.userId,
    scope: { requesterRole: "organizer", requesterId: new ObjectId(owner.userId), organizationId: new ObjectId(owner.organizationId) },
  };
  const outlet = new EventEmitter();
  const changeStream = new EventEmitter();
  const signals = [];
  outlet.readyState = 1;
  outlet.send = (data) => signals.push(data);
  outlet.close = () => { outlet.readyState = 3; outlet.emit("close"); };
  let streamClosed = false;
  let allowed = false;
  changeStream.close = async () => { streamClosed = true; };
  const { GET } = await loadSource("app/api/atendimento/tempo-real/route.ts", {
    "@vercel/functions": {
      upgradeWebSocket: async (handler) => { handler(outlet); return new Response(null, { status: 204 }); },
    },
    "@/lib/support-auth": { getSupportViewer: async () => allowed ? viewer : null },
    "@/lib/support-display": await loadSource("lib/support-display.ts", {}),
    "@/models/SupportTicketDB": {
      watch: (pipeline, options) => {
        assert.equal(pipeline[0].$match["fullDocument.requesterId"], viewer.scope.requesterId);
        assert.equal(pipeline[0].$match["fullDocument.organizationId"], viewer.scope.organizationId);
        assert.equal(options.fullDocument, "updateLookup");
        return changeStream;
      },
    },
  });
  const request = (originHeader = origin) => new NextRequest(origin + "/api/atendimento/tempo-real?role=organizer", {
    headers: { origin: originHeader, upgrade: "websocket" },
  });
  assert.equal((await GET(request("https://other.example.org"))).status, 403);
  assert.equal((await GET(request())).status, 401);
  allowed = true;
  assert.equal((await GET(request())).status, 204);
  try {
    changeStream.emit("change", { fullDocument: { message: "private fixture" } });
    assert.deepEqual(signals, ["updated"]);
  } finally {
    outlet.close();
  }
  assert.equal(streamClosed, true);
});

test("support emails go to the appropriate recipient and link to the signed-in conversation", async () => {
  const sent = [];
  let requesterPresent = true, ticketPresent = true;
  const support = await loadSource("lib/support-display.ts", {});
  const { sendSupportEmail } = await loadSource("lib/support-email.ts", {
    "@/lib/admin-settings": {
      getAdminSettingsRecord: async () => ({ contactEmail: "admin@example.com", publicAppUrl: origin }),
      getSmtpSettings: async () => ({ fromEmail: "smtp@example.com" }),
    },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmail: async (_smtp, payload) => sent.push(payload) },
    "@/lib/support-display": support,
    "@/models/GuestAccountDB": {},
    "@/models/SupportTicketDB": { exists: async filter => { assert.equal(filter._id, ownEventId); assert.equal(filter.requesterId, owner.userId); assert.equal(filter.requesterRole, "organizer"); return ticketPresent; } },
    "@/models/UserDB": {
      exists: async filter => { assert.equal(filter._id, owner.userId); assert.equal(filter.role, "organizer"); assert.deepEqual(filter.emailVerifiedAt, { $type: "date" }); return requesterPresent; },
      findOne: () => ({ select: () => ({ lean: async () => ({ login: "john@example.com" }) }) }),
    },
  });
  const ticket = {
    _id: ownEventId, requesterId: owner.userId, requesterRole: "organizer",
    requesterName: "John <Doe>", subject: "Dúvida de publicação",
  };
  const old = [process.env.SUPPORT_ADMIN_EMAIL, process.env.PUBLIC_APP_URL];
  delete process.env.SUPPORT_ADMIN_EMAIL;
  delete process.env.PUBLIC_APP_URL;
  try {
    await sendSupportEmail(ticket, "opened");
    await sendSupportEmail(ticket, "admin_message");
    assert.deepEqual(sent.map(({ to }) => to), ["admin@example.com", "john@example.com"]);
    assert.match(sent[0].html, /John &lt;Doe&gt; abriu um novo chamado/);
    assert.ok(sent[0].text.includes(origin + support.supportEmailPath("admin", ownEventId)));
    assert.ok(sent[1].text.includes(origin + support.supportEmailPath("organizer", ownEventId)));
    requesterPresent = false;
    await sendSupportEmail(ticket, "opened");
    requesterPresent = true; ticketPresent = false;
    await sendSupportEmail(ticket, "admin_message");
    assert.equal(sent.length, 2, "a delayed notification cannot disclose a deleted account or ticket");
  } finally {
    for (const [i, key] of ["SUPPORT_ADMIN_EMAIL", "PUBLIC_APP_URL"].entries()) {
      if (old[i] === undefined) delete process.env[key];
      else process.env[key] = old[i];
    }
  }
});

test("billing entitlements prioritize monthly capacity and expose package credits", async () => {
  const orgId = new ObjectId(owner.organizationId);
  let subscription = {
    _id: new ObjectId(),
    planName: "Mensal Plus",
    status: "active",
    revokedAt: null,
    expiresAt: new Date(Date.now() + 30 * 86400000),
    maxActiveEvents: 3,
    peoplePerEvent: 100,
  };
  const chargeId = new ObjectId();
  let charges = [{
    _id: chargeId,
    packageCreditGrant: 2,
    peoplePerEvent: 100,
    validUntil: new Date(Date.now() + 30 * 86400000),
  }];
  let publicationCreditCost = 1;
  let activeMonthlyEvents = 1;
  let chargeFilter;
  const billing = await loadSource("lib/billing.ts", {
    "@/lib/mercado-pago": { mercadoPagoActiveMode: () => "test" },
    "@/lib/admin-settings": { getPublicationCreditCost: async () => publicationCreditCost },
    "@/models/BillingLedgerDB": { create: async () => [] },
    "@/models/CheckoutChargeDB": {
      find: (filter) => ((chargeFilter = filter), {
        sort: () => ({
          lean: async () => charges,
        }),
      }),
      findOne: () => ({ lean: async () => null }),
    },
    "@/models/EventPublicationDB": {
      findOne: () => ({ lean: async () => null }),
      countDocuments: async () => 0,
      find: () => ({
        select: () => ({ lean: async () => [] }),
      }),
    },
    "@/models/SubscriptionDB": {
      findOne: () => ({ lean: async () => subscription }),
    },
    "@/models/EventDB": {
      findById: () => ({ select: () => ({ lean: async () => null }) }),
      countDocuments: async () => activeMonthlyEvents,
    },
    "@/models/OrganizationDB": {},
    "@/models/RSVPDB": {},
  });

  const monthly = await billing.getBillingEntitlements(orgId);
  assert.equal(monthly.publicationAllowed, true);
  assert.equal(monthly.benefitKind, "monthly");
  assert.equal(monthly.monthlyUsage.limit, 3);
  assert.equal(monthly.availableCredits, 2);

  activeMonthlyEvents = 3;
  const atLimit = await billing.getBillingEntitlements(orgId);
  assert.equal(atLimit.code, "PLAN_LIMIT_REACHED");
  assert.equal(atLimit.publicationAllowed, false);
  assert.equal(atLimit.availableCredits, 2);
  charges = [];
  assert.equal((await billing.getBillingEntitlements(orgId)).code, "PLAN_LIMIT_REACHED");

  subscription.maxActiveEvents = null;
  activeMonthlyEvents = 20000;
  const unlimited = await billing.getBillingEntitlements(orgId);
  assert.equal(unlimited.publicationAllowed, true);
  assert.equal(unlimited.benefitKind, "monthly");
  assert.equal(unlimited.monthlyUsage.limit, null);
  subscription = null;
  const packageOnly = await billing.getBillingEntitlements(orgId);
  assert.equal(packageOnly.publicationAllowed, false);
  assert.equal(packageOnly.code, "PLAN_REQUIRED");

  charges = [{
    _id: chargeId,
    packageCreditGrant: 1,
    peoplePerEvent: 100,
    validUntil: new Date(Date.now() + 30 * 86400000),
  }];
  const credits = await billing.getBillingEntitlements(orgId);
  assert.equal(credits.publicationAllowed, true);
  assert.equal(credits.benefitKind, "package");
  assert.equal(credits.availableCredits, 1);
  assert.equal(credits.publicationCreditCost, 1);
  assert.equal(Object.hasOwn(chargeFilter, "validUntil"), false);
  assert.equal(chargeFilter.status, "approved");
  charges[0].validUntil = new Date("2020-01-01T00:00:00Z");
  const oldCredits = await billing.getBillingEntitlements(orgId);
  assert.equal(oldCredits.availableCredits, 1);
  assert.equal(oldCredits.creditOptions[0].validUntil, null);

  publicationCreditCost = 2;
  const insufficient = await billing.getBillingEntitlements(orgId);
  assert.equal(insufficient.publicationAllowed, false);
  assert.equal(insufficient.publicationCreditCost, 2);
  assert.equal(insufficient.availableCredits, 1);

  charges = [
    { _id: chargeId, packageCreditGrant: 1, peoplePerEvent: 100, validUntil: new Date(Date.now() + 30 * 86400000) },
    { _id: new ObjectId(), packageCreditGrant: 1, peoplePerEvent: 100, validUntil: new Date(Date.now() + 29 * 86400000) },
  ];
  const combinedBalance = await billing.getBillingEntitlements(orgId);
  assert.equal(combinedBalance.publicationAllowed, true);
  assert.equal(combinedBalance.availableCredits, 2);

  charges = [{
    _id: chargeId,
    packageCreditGrant: 2,
    peoplePerEvent: 100,
    validUntil: new Date(Date.now() + 30 * 86400000),
  }];
  const exactCost = await billing.getBillingEntitlements(orgId);
  assert.equal(exactCost.publicationAllowed, true);
  assert.equal(exactCost.benefitKind, "package");
  assert.equal(exactCost.availableCredits, 2);
});

test("package publication debits the configured credit cost across compatible balances", async () => {
  const orgId = new ObjectId(owner.organizationId);
  const eventId = new ObjectId(ownEventId);
  const session = {};
  const charges = [0, 1].map(() => ({
    _id: new ObjectId(),
    packageCreditGrant: 1,
    peoplePerEvent: 100,
    paidAt: new Date("2026-11-01T00:00:00Z"),
    publicationPeriodDays: 30,
    validUntil: new Date(Date.now() + 30 * 86400000),
  }));
  let subscription = null;
  let activeMonthlyEvents = 0;
  const consumed = new Map();
  const savedPublications = [];
  const ledgers = [];
  function EventPublication(data) {
    Object.assign(this, data);
    this.save = async () => {
      savedPublications.push(data);
      return this;
    };
  }
  EventPublication.findOne = () => ({ session: () => ({ lean: async () => null }) });
  EventPublication.find = () => ({
    select: () => ({
      session: () => ({ lean: async () => [] }),
    }),
  });
  const event = {
    _id: eventId,
    organizationId: orgId,
    eventName: "Celebração",
    dateOfEvent: "2027-01-10",
    timeOfEvent: "18:00",
    addressOfEvent: "Rua Principal",
    city: "São Paulo",
    state: "SP",
    guests: [],
    billingGrant: null,
    published: false,
  };
  const billing = await loadSource("lib/billing.ts", {
    "@/lib/mercado-pago": { mercadoPagoActiveMode: () => "test" },
    "@/lib/admin-settings": { getPublicationCreditCost: async () => 2 },
    "@/models/OrganizationDB": { updateOne: async () => ({ matchedCount: 1 }) },
    "@/models/EventDB": {
      findOne: () => ({ session: async () => event }),
      findById: () => ({
        select: () => ({
          session: () => ({ lean: async () => ({ guests: [] }) }),
        }),
      }),
      updateOne: async () => ({ matchedCount: 1 }),
      countDocuments: () => ({ session: async () => activeMonthlyEvents }),
    },
    "@/models/RSVPDB": { aggregate: () => ({ session: async () => [] }) },
    "@/models/SubscriptionDB": {
      findOne: () => ({ session: () => ({ lean: async () => subscription }) }),
    },
    "@/models/CheckoutChargeDB": {
      find: () => ({
        sort: () => ({
          session: () => ({ lean: async () => charges }),
        }),
      }),
      updateOne: async (filter, update) => {
        consumed.set(String(filter._id), update.$inc.packageCreditConsumed);
      },
    },
    "@/models/EventPublicationDB": EventPublication,
    "@/models/BillingLedgerDB": {
      create: async (rows) => { ledgers.push(...rows); },
    },
  });

  subscription = {
    _id: new ObjectId(),
    status: "active",
    expiresAt: new Date(Date.now() + 30 * 86400000),
    peoplePerEvent: 100,
    maxActiveEvents: 1,
  };
  const priorityGrant = await billing.activateEventPublication(orgId, eventId, session, "package");
  assert.equal(priorityGrant.kind, "monthly");
  assert.equal(consumed.size, 0);
  assert.ok(ledgers.every((entry) => entry.kind !== "credit_consumed"));
  activeMonthlyEvents = 1;
  await assert.rejects(
    billing.activateEventPublication(orgId, eventId, session, "package"),
    (error) => error.code === "PLAN_LIMIT_REACHED",
  );
  assert.equal(consumed.size, 0);

  subscription.maxActiveEvents = null;
  activeMonthlyEvents = 20000;
  const unlimitedGrant = await billing.activateEventPublication(orgId, eventId, session, "monthly");
  assert.equal(unlimitedGrant.kind, "monthly");
  assert.equal(consumed.size, 0);

  subscription = null;
  savedPublications.length = 0;
  const grant = await billing.activateEventPublication(orgId, eventId, session, "package");
  assert.equal(grant.kind, "package");
  assert.ok(grant.activatedAt instanceof Date);
  assert.equal(grant.validUntil.getTime() - grant.activatedAt.getTime(), 30 * 86400000);
  assert.equal(grant.chargeId, charges[0]._id);
  assert.deepEqual([...consumed.values()], [1, 1]);
  assert.equal(savedPublications.length, 1);
  assert.equal(savedPublications[0].creditsConsumed, 2);
  assert.equal(savedPublications[0].validUntil.getTime(), grant.validUntil.getTime());
  assert.equal(savedPublications[0].creditAllocations.length, 2);
  assert.ok(ledgers.some((entry) => entry.kind === "credit_consumed" && entry.metadata.creditsConsumed === 2));
});

test("prepaid publication rights expire after their validity but legacy grants without a deadline remain active; monthly rights expire", async () => {
  const orgId = new ObjectId(owner.organizationId);
  let chargeApproved = true;
  const billing = await loadSource("lib/billing.ts", {
    "@/lib/mercado-pago": { mercadoPagoActiveMode: () => "test" },
    "@/lib/admin-settings": { getPublicationCreditCost: async () => 1 },
    "@/models/BillingLedgerDB": { create: async () => [] },
    "@/models/CheckoutChargeDB": {
      findOne: () => ({ lean: async () => chargeApproved ? { _id: new ObjectId() } : null }),
    },
    "@/models/EventPublicationDB": {},
    "@/models/SubscriptionDB": {
      findOne: () => ({
        lean: async () => ({
          revokedAt: null,
          expiresAt: new Date(Date.now() - 1000),
          status: "expired",
        }),
      }),
    },
    "@/models/EventDB": {},
    "@/models/OrganizationDB": {},
    "@/models/RSVPDB": {},
  });

  const expiredPackage = await billing.isEventPublicationActive({
    organizationId: orgId,
    billingGrant: {
      kind: "package",
      chargeId: new ObjectId(),
      peoplePerEvent: 100,
      mode: "test",
      status: "active",
      validUntil: new Date(Date.now() - 1000),
    },
  });
  assert.equal(expiredPackage, false);
  const activePackage = { organizationId: orgId, billingGrant: { kind: "package", chargeId: new ObjectId(), peoplePerEvent: 100, mode: "test", status: "active", validUntil: new Date(Date.now() + 86400000) } };
  assert.equal(await billing.isEventPublicationActive(activePackage), true);
  assert.equal(await billing.isEventPublicationActive({ ...activePackage, billingGrant: { ...activePackage.billingGrant, validUntil: null } }), true);
  chargeApproved = false;
  assert.equal(await billing.isEventPublicationActive(activePackage), false);
  assert.equal(await billing.isEventPublicationActive({ organizationId: orgId, billingGrant: { kind: "package", chargeId: new ObjectId(), peoplePerEvent: 100, mode: "test", status: "active" } }), false);

  const expiredMonthly = await billing.isEventPublicationActive({
    organizationId: orgId,
    billingGrant: {
      kind: "monthly",
      chargeId: new ObjectId(),
      peoplePerEvent: 100,
      mode: "test",
      status: "active",
      validUntil: new Date(Date.now() + 86400000),
    },
  });
  assert.equal(expiredMonthly, false);
});

test("issuing individual links enforces the feature flag on the API", async () => {
  const { POST: issue } = await loadSource("app/api/organizador/eventos/[id]/convites/route.ts", {
    "@/lib/organizer-auth": { getOrganizerScope: async () => owner },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/lib/feature-flags": { featureEnabled: async (key) => { assert.equal(key, "individualInvitations"); return false; } },
    "@/lib/individual-invitations": {},
    "@/lib/db-transaction": { withDbTransaction: () => assert.fail("Disabled operations cannot write") },
    "@/lib/audit": {},
    "@/models/IndividualInvitationDB": {},
    "@/models/EventDB": {},
    "@/models/GuestAccountDB": {},
    "@/models/RSVPDB": {},
  });
  const result = await issue(new NextRequest(origin + "/convites", {
    headers: { origin, "Content-Type": "application/json" }, method: "POST",
    body: JSON.stringify({ guestId: otherEventId, email: "guest@example.test", days: 7 }),
  }), { params: Promise.resolve({ id: ownEventId }) });
  assert.equal(result.status, 403);
});

test("billing cron reconciles pending orders and records the active mode in the ledger", async () => {
  process.env.CRON_SECRET = "cron-secret-0123456789";
  const synced = [];
  const ledger = [];
  let orderFilter;
  const right = { _id: new ObjectId(), eventId: new ObjectId(ownEventId), organizationId: new ObjectId(owner.organizationId), chargeId: new ObjectId(), mode: "test", validUntil: new Date(0) };
  const expiredRights = [], expiredEvents = [];
  const chain = (rows) => ({ lean: async () => rows });
  const { GET } = await loadSource("app/api/cron/billing/route.ts", {
    "@/lib/mongodb": async () => {},
    "@/lib/db-transaction": { withDbTransaction: async work => work({ fixtureTransaction: true }) },
    "@/lib/mercado-pago": { mercadoPagoActiveMode: async () => "test" },
    "@/lib/mercado-pago-payment-sync": { syncMercadoPagoPayment: async (order) => { synced.push(String(order._id)); return true; } },
    "@/lib/checkout-closure": {closeUnpaidCheckout:async()=>assert.fail("Ordinary orders use normal reconciliation")},
    "@/lib/notifications/cycle": { runAutomationCycle: async () => ({ ran: true, scheduled: {}, processed: 0 }) },
    "@/lib/notifications/triggers": { notifyOrganizationOwner: async () => {} },
    "@/models/SubscriptionDB": {
      find: () => chain([{ _id: "s1", organizationId: owner.organizationId, expiresAt: new Date(0) }]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    "@/models/EventPublicationDB": {
      find: filter => filter.kind === "package" ? { sort: () => ({ limit: () => chain([right]) }) } : chain([]),
      updateOne: async (filter, update, options) => { assert.equal(options.session.fixtureTransaction, true); expiredRights.push({filter,update}); return {modifiedCount:1}; },
    },
    "@/models/EventDB": { updateOne: async (filter, update, options) => { assert.equal(options.session.fixtureTransaction, true); expiredEvents.push({filter,update}); return {modifiedCount:1}; } },
    "@/models/BillingLedgerDB": { create: async (rows) => { ledger.push(...rows); } },
    "@/models/CheckoutChargeDB": { countDocuments: async () => 0, exists: async () => null },
    "@/models/CheckoutOrderDB": {
      find: (filter) => {
        orderFilter = filter;
        return { sort: () => ({ limit: () => chain([{ _id: "o1" }, { _id: "o2" }]) }) };
      },
    },
  });
  const denied = await GET(new NextRequest(origin + "/api/cron/billing"));
  assert.equal(denied.status, 401);
  const ok = await GET(new NextRequest(origin + "/api/cron/billing", { headers: { authorization: "Bearer cron-secret-0123456789" } }));
  const body = await ok.json();
  assert.deepEqual(synced, ["o1", "o2"]);
  assert.equal(ok.status, 200);
  assert.equal(body.ordersChecked, 2);
  assert.equal(body.packageRightsExpired, 1);
  assert.equal(expiredRights[0].filter.validUntil, right.validUntil);
  assert.equal(expiredEvents[0].filter["billingGrant.validUntil"], right.validUntil);
  assert.equal(expiredEvents[0].update.$set.published, false);
  assert.equal(ledger.at(-1).metadata.reason, "publication_expired");
  assert.ok(orderFilter.paymentState.$in.includes("expired"));
  assert.equal(ledger[0].mode, "test");
});

test("admin payment reprocess requires an admin, queries the provider and is audited", async () => {
  let admin = null;
  const audits = [];
  let synced = 0;
  const order = { _id: ownEventId, organizationId: owner.organizationId, paymentState: "awaiting_payment" };
  const { POST } = await loadSource("app/api/admin/pagamentos/reprocessar/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => admin },
    "@/lib/audit": { recordAudit: async (entry) => { audits.push(entry); } },
    "@/lib/mongodb": async () => {},
    "@/lib/mercado-pago-payment-sync": { syncMercadoPagoPayment: async () => { synced += 1; order.paymentState = "approved"; return true; } },
    "@/models/CheckoutOrderDB": { findById: () => ({ lean: async () => order, select: () => ({ lean: async () => order }) }) },
  });
  const call = (body) => POST(new NextRequest(origin + "/api/admin/pagamentos/reprocessar", { headers: { origin, "Content-Type": "application/json" }, method: "POST", body: JSON.stringify(body) }));
  assert.equal((await call({ orderId: ownEventId })).status, 401);
  assert.equal(synced, 0);
  admin = { id: owner.userId };
  assert.equal((await call({ orderId: "invalid" })).status, 400);
  const response = await call({ orderId: ownEventId });
  assert.deepEqual(await response.json(), { checked: true, paymentState: "approved" });
  assert.equal(audits[0].action, "payment.reprocess");
});

test("organizer profile stores a validated phone and rejects invalid numbers", async () => {
  const user = { name: "Ana", phone: undefined, async save() { return this; } };
  const { PATCH } = await loadSource("app/api/organizador/conta/route.ts", {
    "@/lib/profile-photo": { uploadProfilePhoto: async () => { throw new Error("unexpected upload"); }, deleteProfilePhoto: async () => {} },
    "@/lib/audit": { recordAudit: async () => {} },
    "@/lib/db-transaction": { withDbTransaction: (work) => work({}) },
    "@/lib/organizer-auth": { getOrganizerScope: async () => owner, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/lib/phone": await loadSource("lib/phone.ts", {}),
    "@/models/UserDB": { findOne: () => ({ select: () => ({ session: async () => user }) }) },
    "@/models/OrganizationDB": { updateMany: async () => ({ matchedCount: 1 }) },
  });
  const send = (body) => PATCH(new NextRequest(origin + "/api/organizador/conta", { headers: { origin, "Content-Type": "application/json" }, method: "PATCH", body: JSON.stringify(body) }));
  assert.equal((await send({ name: "Ana", phone: "123" })).status, 400);
  assert.equal((await send({ name: "Ana", phone: "(11) 3456-7890" })).status, 400);
  assert.equal((await send({ name: "Ana", phone: "(00) 9 1234-5678" })).status, 400);
  assert.equal((await send({ name: "Ana", phone: "(11) 91234-5678" })).status, 200);
  assert.equal(user.phone, "11912345678");
  assert.equal((await send({ name: "Ana", phone: "" })).status, 200);
  assert.equal(user.phone, undefined);
});

test("public event listing is gone and effective publication status is computed per event", async () => {
  const route = await loadSource("app/api/event/route.ts", {
    "@/lib/audit": {}, "@/lib/db-transaction": {}, "@/lib/admin-auth": { getAdminSession: async () => null },
    "@/lib/event-schema": {}, "@/lib/event-slug": {}, "@/models/EventDB": {},
  });
  assert.equal(route.GET, undefined);

  let active = true;
  const { getEffectivePublicationStatus } = await loadSource("lib/event-publication-status.ts", {
    "@/lib/billing": { isEventPublicationActive: async () => active },
  });
  const grant = { kind: "package" };
  assert.equal(await getEffectivePublicationStatus({ archivedAt: new Date() }), "archived");
  assert.equal(await getEffectivePublicationStatus({ published: false }), "draft");
  assert.equal(await getEffectivePublicationStatus({ published: false, billingGrant: grant }), "paused");
  assert.equal(await getEffectivePublicationStatus({ published: true, billingGrant: grant }), "published");
  active = false;
  assert.equal(await getEffectivePublicationStatus({ published: true, billingGrant: grant }), "expired");
  assert.equal(await getEffectivePublicationStatus({ published: false, billingGrant: grant }), "expired");
});

test("event broadcasts are blocked while the invitation is unpublished or expired", async () => {
  let active = false;
  let sent = 0;
  const chain = (rows) => ({ select: () => ({ lean: async () => rows }), lean: async () => rows });
  const { sendEventBroadcast } = await loadSource("lib/event-broadcast.ts", {
    "@/lib/feature-flags": { featureEnabled: async () => true },
    "@/lib/admin-settings": { getAdminSettingsRecord: async () => ({}), getSmtpSettings: async () => ({ enabled: true }) },
    "@/lib/email-notifications": { DEFAULT_EMAIL_BUTTON_LABEL: "Abrir", DEFAULT_EMAIL_BUTTON_URL: "{{link_convite}}", VARIABLE_NAMES: [], buildEmailHtml: () => "", emailBodyToHtml: () => "", isValidEmailButtonUrl: () => true },
    "@/lib/email-variables": { buildEventEmailVariables: () => ({}), resolveOrganizerIdentity: () => ({ name: "", contact: "" }), resolvePublicAppUrl: () => origin },
    "@/lib/mongodb": async () => {},
    "@/lib/db-transaction": { withDbTransaction: async work => work({}) },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmailBatch: async () => { sent += 1; return []; } },
    "@/lib/billing": { isEventPublicationActive: async () => active },
    "@/models/EventDB": { findOne: () => chain({ _id: ownEventId, published: true }) },
    "@/models/EmailNotificationDB": { insertMany: async () => [] },
    "@/models/GuestAccountDB": { find: () => chain([]) },
    "@/models/RSVPDB": { find: () => chain([]) },
  });
  const outcome = await sendEventBroadcast({ eventId: ownEventId, recipientIds: ["r1"], subject: "Aviso", message: "Olá" });
  assert.deepEqual(outcome, { status: "unavailable", reason: "event_inactive" });
  assert.equal(sent, 0);
  active = true;
  assert.equal((await sendEventBroadcast({ eventId: ownEventId, recipientIds: ["r1"], subject: "Aviso", message: "Olá" })).reason, "no_recipients");
});

test("organizer notification settings are scoped to the owning organization and unauthenticated calls fail", async () => {
  let scope = null;
  const filters = [];
  const { GET, PATCH } = await loadSource("app/api/organizador/eventos/[id]/notificacoes/route.ts", {
    "@/lib/organizer-auth": { getOrganizerScope: async () => scope, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/lib/event-notification-settings": {
      EventNotificationsPatchSchema: loadPackage("zod").object({ emailNotificationsEnabled: loadPackage("zod").boolean() }).strict(),
      isEventObjectId: (id) => /^[a-f0-9]{24}$/i.test(id),
      loadEventNotificationSettings: async (filter) => { filters.push(filter); return filter.organizationId === owner.organizationId ? { eventName: "Meu evento" } : null; },
      updateEventNotificationSettings: async (filter) => { filters.push(filter); return { status: "ok", settings: {} }; },
    },
  });
  const ctx = { params: Promise.resolve({ id: ownEventId }) };
  const url = origin + "/api/organizador/eventos/x/notificacoes";
  assert.equal((await GET(new NextRequest(url), ctx)).status, 401);
  scope = { userId: owner.userId, organizationId: otherOrganization };
  assert.equal((await GET(new NextRequest(url), ctx)).status, 404);
  scope = owner;
  assert.equal((await GET(new NextRequest(url), ctx)).status, 200);
  assert.deepEqual(filters.at(-1), { _id: ownEventId, organizationId: owner.organizationId, archivedAt: null });
  assert.equal((await PATCH(new NextRequest(url, { headers: { origin, "Content-Type": "application/json" }, method: "PATCH", body: JSON.stringify({ emailNotificationsEnabled: false, extra: 1 }) }), ctx)).status, 400);
  assert.equal((await PATCH(new NextRequest(url, { headers: { origin, "Content-Type": "application/json" }, method: "PATCH", body: JSON.stringify({ emailNotificationsEnabled: false }) }), ctx)).status, 200);
});

test("organizer broadcast is scoped to the organization, throttled and delegates recipient selection to the server", async () => {
  let scope = owner;
  let recent = false;
  const sends = [];
  const lib = await loadSource("lib/event-broadcast-http.ts", {
    "next/server": { NextResponse },
    "@/lib/event-broadcast": { MAX_BROADCAST_RECIPIENTS: 200 },
  });
  const { POST } = await loadSource("app/api/organizador/eventos/[id]/aviso/route.ts", {
    "@/lib/event-broadcast": {
      getEventBroadcastOverview: async () => null,
      unknownBroadcastVariables: () => [],
      sendEventBroadcast: async (input) => { sends.push(input); return { status: "completed", result: { sent: 1, failed: 0, failures: [] } }; },
    },
    "@/lib/event-broadcast-http": lib,
    "@/lib/organizer-auth": { getOrganizerScope: async () => scope, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/models/EmailNotificationDB": { exists: async () => recent },
    "@/models/EventDB": { exists: async (filter) => filter.organizationId === owner.organizationId ? { _id: ownEventId } : null, findOne: filter => ({ select: () => ({ lean: async () => filter.organizationId === owner.organizationId ? { _id: ownEventId, ticketingMode: false } : null }) }) },
  });
  const ctx = { params: Promise.resolve({ id: ownEventId }) };
  const call = () => POST(new NextRequest(origin + "/x", { headers: { origin, "Content-Type": "application/json" }, method: "POST", body: JSON.stringify({ subject: "Aviso", message: "Mensagem longa o bastante", recipientIds: ["r1"] }) }), ctx);
  scope = null;
  assert.equal((await call()).status, 401);
  scope = { userId: owner.userId, organizationId: otherOrganization };
  assert.equal((await call()).status, 404);
  assert.equal(sends.length, 0);
  scope = owner;
  recent = true;
  assert.equal((await call()).status, 429);
  recent = false;
  assert.equal((await call()).status, 200);
  assert.equal(sends[0].organizationId, owner.organizationId);
});

test("invitation versions are only readable by the owning organization", async () => {
  let ownerOrg = owner.organizationId;
  const designModule = await loadSource("lib/invitation-design.ts", {});
  const { GET } = await loadSource("app/api/organizador/eventos/[id]/versoes/route.ts", {
    "@/lib/organizer-auth": { getOrganizerScope: async () => ({ ...owner, organizationId: ownerOrg }), organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/lib/invitation-design": designModule,
    "@/models/EventDB": { exists: async (filter) => filter.organizationId === owner.organizationId ? { _id: ownEventId } : null },
    "@/models/InvitationRevisionDB": {
      findOne: () => ({ select: () => ({ lean: async () => ({ design: designModule.DEFAULT_INVITATION_DESIGN }) }) }),
      find: () => ({ select: () => ({ sort: () => ({ limit: () => ({ lean: async () => [{ number: 2, action: "publish", createdAt: new Date(0) }] }) }) }) }),
    },
  });
  const ctx = { params: Promise.resolve({ id: ownEventId }) };
  const get = (query = "") => GET(new NextRequest(origin + "/x" + query), ctx);
  assert.equal((await get()).status, 200);
  assert.equal((await get("?numero=2")).status, 200);
  assert.equal((await get("?numero=abc")).status, 400);
  ownerOrg = otherOrganization;
  assert.equal((await get()).status, 404);
});

test("executive dashboard windows use equivalent completed calendar days in São Paulo", async () => {
  const { dashboardDateRanges } = await loadSource("lib/admin-dashboard-metrics.ts", {
    "@/lib/mongodb": {},
    "@/lib/timezone": await loadSource("lib/timezone.ts", {}),
    ...Object.fromEntries([
      "BillingLedgerDB", "CheckoutChargeDB", "CheckoutOrderDB", "EventDB",
      "OrganizationDB", "PaymentDB", "SubscriptionDB",
    ].map((model) => [`@/models/${model}`, {}])),
  });
  const now = new Date("2026-12-05T02:59:59Z");
  const range = dashboardDateRanges(7, now);
  assert.equal(range.start.toISOString(), "2026-11-27T03:00:00.000Z");
  assert.equal(range.previousStart.toISOString(), "2026-11-20T03:00:00.000Z");
  assert.equal(range.end.toISOString(), "2026-12-04T03:00:00.000Z");
  assert.deepEqual(range.months.map(({ key }) => key), [
    "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
  ]);
  assert.equal(dashboardDateRanges(90, now).queryStart.toISOString(), "2026-06-07T03:00:00.000Z");
});


test("legacy organizer unread counts and mutations retain the authenticated member scope", async () => {
  const queries = [];
  const feedCalls = [], mutations = [];
  const { GET, PATCH } = await loadSource("app/api/organizador/notificacoes/route.ts", {
    "@/lib/organizer-auth": { getOrganizerScope: async () => owner, organizerAuthorizationError: () => NextResponse.json({}, { status: 401 }) },
    "@/lib/mongodb": async () => {},
    "@/models/EventDB": { find: (filter) => { assert.equal(filter.organizationId, owner.organizationId); return { select: () => ({ lean: async () => [{ _id: ownEventId }] }) }; } },
    "@/models/ParticipationRequestDB": { countDocuments: async (filter) => { queries.push(filter); return 0; } },
    "@/lib/notification-center/feed": {
      listNotificationFeed: async (principal, query) => { feedCalls.push({ principal, query }); return { pagination: { total: query.category === "billing" ? 2 : 1 } }; },
      markLegacyOrganizerNotificationsRead: async (principal, source, ids) => { mutations.push({ principal, source, ids }); return { updated: 0 }; },
    },
  });
  const url = origin + "/api/organizador/notificacoes";
  const data = await (await GET(new NextRequest(url))).json();
  assert.equal(data.unread, 1);
  assert.equal(data.billingUnread, 2);
  assert.equal((await PATCH(new NextRequest(url, { headers: { origin, "Content-Type": "application/json" }, method: "PATCH", body: JSON.stringify({ ids: [otherEventId] }) }))).status, 200);
  assert.equal((await PATCH(new NextRequest(url, { headers: { origin, "Content-Type": "application/json" }, method: "PATCH", body: JSON.stringify({ ids: [otherEventId], kind: "billing" }) }))).status, 200);
  for (const filter of queries) assert.deepEqual(filter.eventId.$in, [ownEventId]);
  for (const { principal } of [...feedCalls, ...mutations]) {
    assert.equal(principal.organizationId, String(owner.organizationId)); assert.equal(principal.subjectId, String(owner.userId));
    assert.equal(principal.recipientKey, `organizer:${owner.userId}:${owner.organizationId}`);
  }
  assert.deepEqual(feedCalls.map(({ query }) => [query.category, query.filter]), [["activity", "unread"], ["billing", "unread"]]);
  assert.deepEqual(mutations.map(({ source, ids }) => [source, ids]), [["change", [otherEventId]], ["billing", [otherEventId]]]);
});

test("global admin notification clearing never mutates organizer events", async () => {
  const filters = [];
  const { DELETE } = await loadSource("app/api/dashboard/notifications/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => ({ id: owner.userId }), adminAuthorizationError: async () => null },
    "@/lib/mongodb": async () => {},
    "@/models/EventDB": { distinct: async (field, filter) => { assert.equal(field, "_id"); assert.equal(filter.organizationId, null); return [legacyEventId]; } },
    "@/models/ParticipationRequestDB": { updateMany: async (filter) => { filters.push(filter); return { modifiedCount: 0 }; } },
    "@/models/RSVPChangeNotificationDB": { updateMany: async (filter) => { filters.push(filter); return { modifiedCount: 0 }; } },
  });
  assert.equal((await DELETE(new NextRequest(origin, { method: "DELETE", headers: { origin } }))).status, 200);
  assert.equal(filters.length, 2);
  for (const filter of filters) assert.deepEqual(filter.eventId.$in, [legacyEventId]);
});

test("RSVP response emails distinguish statuses and target verified organization owners", async () => {
  const sent = [];
  const { sendRsvpResponseEmails } = await loadSource("lib/rsvp-response-email.ts", {
    "@/lib/admin-settings": { getSmtpSettings: async () => ({ enabled: true }), getAdminSettingsRecord: async () => ({}) },
    "@/lib/smtp": { isSmtpConfigured: () => true, sendNotificationEmail: async (_smtp, mail) => { sent.push(mail); } },
    "@/lib/email-variables": { resolvePublicAppUrl: () => origin },
    "@/lib/timezone": { formatDateTimeInTimeZone: () => "07/12/2026 18:00" },
    "@/models/EventDB": { findById: () => ({ select: () => ({ lean: async () => ({ organizationId: owner.organizationId, eventName: "Casamento", dateOfEvent: "2026-12-10", timeOfEvent: "19:00", addressOfEvent: "Salão", city: "Brasília", state: "DF" }) }) }) },
    "@/models/GuestAccountDB": { findById: () => ({ select: () => ({ lean: async () => ({ email: "guest@example.test", emailVerified: true }) }) }) },
    "@/models/OrganizationMemberDB": { find: (filter) => { assert.equal(filter.organizationId, owner.organizationId); assert.equal(filter.role, "owner"); return { select: () => ({ lean: async () => [{ userId: owner.userId }] }) }; } },
    "@/models/UserDB": { find: (filter) => { assert.equal(filter.role, "organizer"); assert.deepEqual(filter._id.$in, [owner.userId]); return { select: () => ({ lean: async () => [{ login: "owner@example.test" }] }) }; } },
  });
  for (const status of ["confirmed", "maybe", "declined"]) {
    await sendRsvpResponseEmails({ eventId: ownEventId, accountId: owner.userId, name: "Convidado", status, companionCount: status === "confirmed" ? 3 : 0, childCompanionCount: status === "confirmed" ? 1 : 0, updated: false });
  }
  assert.equal(sent.length, 6);
  assert.equal(new Set(sent.filter(mail => mail.to === "guest@example.test").map(mail => mail.subject)).size, 3);
  assert.equal(sent.filter(mail => mail.to === "owner@example.test").length, 3);
  assert.ok(sent[0].text.includes("2 adulto(s) e 1 criança(s)"));
  assert.ok(sent[0].text.includes("10/12/2026"));
  assert.ok(sent[0].text.includes("Salão"));
  assert.ok(sent.every(mail => mail.html.includes("/images/logo.png")));
});

test("checkout cancellation releases locks only after provider confirmation", async () => {
  const order = {
    _id: new ObjectId(ownEventId), organizationId: owner.organizationId, mode: "test", kind: "monthly",
    collectorId: "345", currency: "BRL", amountCents: 2990, checkoutState: "ready", paymentState: "awaiting_payment",
    createdAt: new Date(Date.now() - 3600000), providerResourceId: "agreement-123",
  };
  let agreementStatus = "pending";
  let failProvider = false;
  let chargeExists = false;
  let updates = [];
  let ownerAllowed = true, mfaAllowed = true;
  let providerCalls = 0;
  const { POST } = await loadSource("app/api/organizador/checkout/[orderId]/cancelar/route.ts", {
    "@/lib/organizer-auth": { getOrganizerScope: async () => owner },
    "@/lib/ticketing/marketplace": { isSellerOwner: async scope => { assert.equal(scope, owner); return ownerAllowed; } },
    "@/lib/organizer-financial-mfa": { requireOrganizerFinancialMfa: async (_request, scope) => {
      assert.equal(scope, owner);
      if (!mfaAllowed) return NextResponse.json({ code: "MFA_REQUIRED" }, { status: 403 });
      const verifiedAt = new Date();
      return { sessionId: "507f1f77bcf86cd799439014", subjectId: String(scope.userId), organizationId: String(scope.organizationId),
        factorVersion: "a".repeat(64), verifiedAt, verifiedUntil: new Date(verifiedAt.getTime() + 15 * 60_000) };
    } },
    "@/lib/mercado-pago-checkout": { getMercadoPagoCheckout: async () => ({ connection: { token: "fixture", collectorId: "345" } }) },
    "@/lib/mercado-pago-reconciliation": { recurringAgreement: { parse: raw => raw } },
    "@/lib/mercado-pago": { mercadoPagoRequest: async (path, token, init) => {
      providerCalls++;
      if (failProvider) return new Response(null, { status: 503 });
      if (path.startsWith("/authorized_payments/search?")) return Response.json({ results: [], paging: { total: 0 } });
      assert.equal(path, "/preapproval/agreement-123");
      if (init?.method === "PUT") agreementStatus = "cancelled";
      return Response.json({ id: "agreement-123", external_reference: ownEventId, collector_id: "345",
        status: agreementStatus, auto_recurring: { frequency: 1, frequency_type: "months", currency_id: "BRL", transaction_amount: 29.90 } });
    }},
    "@/models/CheckoutOrderDB": {
      findOne: filter => ({ lean: async () => {
        assert.equal(filter.organizationId, owner.organizationId);
        return filter._id === ownEventId ? order : null;
      }}),
      updateOne: async (filter, update) => { updates.push({ filter, update }); return { matchedCount: 1 }; },
    },
    "@/models/CheckoutChargeDB": { exists: async () => chargeExists },
  });
  const cancel = (id = ownEventId) => POST(new NextRequest(origin, { headers: { origin }, method: "POST" }), { params: Promise.resolve({ orderId: id }) });
  ownerAllowed = false;
  assert.equal((await cancel()).status, 403);
  ownerAllowed = true; mfaAllowed = false;
  const unverified = await cancel(); assert.equal(unverified.status, 403); assert.equal((await unverified.json()).code, "MFA_REQUIRED");
  assert.equal(updates.length, 0); assert.equal(providerCalls, 0);
  mfaAllowed = true;
  assert.equal((await cancel(otherEventId)).status, 404);
  failProvider = true;
  assert.equal((await cancel()).status, 409);
  assert.equal(updates.length, 0);
  failProvider = false;
  chargeExists = true;
  assert.equal((await cancel()).status, 409);
  assert.equal(updates.length, 0);
  chargeExists = false;
  agreementStatus = "authorized";
  assert.equal((await cancel()).status, 409);
  assert.equal(updates.length, 0);
  agreementStatus = "pending";
  assert.equal((await cancel()).status, 200);
  assert.equal(agreementStatus, "cancelled");
  assert.equal(updates[0].update.$set.paymentState, "canceled");
  assert.equal(updates[0].update.$unset.monthlySlot, 1);
  assert.equal(updates[0].update.$unset.checkoutSlot, 1);
});

test("remarketing settings are disabled by default and accept only validated provider IDs", async () => {
  const { marketingSettingsSchema, marketingDefaults } = await loadSource("lib/marketing-settings.ts", {
    "@/lib/mongodb": async () => {},
    "@/models/MarketingSettingsDB": {},
  });
  assert.equal(marketingDefaults.googleEnabled, false);
  assert.equal(marketingDefaults.metaEnabled, false);
  assert.equal(marketingSettingsSchema.safeParse({ ...marketingDefaults, googleEnabled: true }).success, false);
  assert.equal(marketingSettingsSchema.safeParse({ ...marketingDefaults, metaEnabled: true, metaPixelId: "<script>" }).success, false);
  assert.equal(marketingSettingsSchema.safeParse({ ...marketingDefaults, googleEnabled: true, googleAdsId: "AW-123456789", metaEnabled: true, metaPixelId: "123456789012345" }).success, true);
  assert.equal(marketingSettingsSchema.safeParse({ ...marketingDefaults, arbitraryScript: "alert(1)" }).success, false);
});

test("remarketing admin API rejects unauthenticated settings changes", async () => {
  const { PATCH } = await loadSource("app/api/admin/marketing/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => null },
    "@/lib/marketing-settings": {},
    "@/lib/db-transaction": {},
    "@/lib/audit": {},
    "@/models/MarketingSettingsDB": {},
    "@/lib/mongodb": async () => {},
  });
  const response = await PATCH(new NextRequest(origin + "/api/admin/marketing", {
    method: "PATCH", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ googleEnabled: true }),
  }));
  assert.equal(response.status, 401);
});


test("provider settings preserve independent validation and suppress unverified public tags", async () => {
  const stored = { googleAdsId: "AW-123456789", googleEnabled: true, googleVerifiedAt: null,
    metaPixelId: "123456789012345", metaEnabled: true, metaVerifiedAt: new Date("2026-01-01"), googleTrackInviteClick: false, metaTrackInviteClick: true };
  const lib = await loadSource("lib/marketing-settings.ts", {
    "@/lib/mongodb": async () => {},
    "@/models/MarketingSettingsDB": { findOne: () => ({ lean: async () => stored }) },
  });
  const result = await lib.readMarketingSettings();
  assert.equal(result.googleEnabled, false);
  assert.equal(result.metaEnabled, true);
  assert.equal(result.googleTrackInviteClick, false);
  assert.equal(result.metaTrackInviteClick, true);
  const googleFields = Object.values(lib.providerFields("google-ads"));
  const metaFields = Object.values(lib.providerFields("meta-pixel"));
  assert.equal(googleFields.some(field => metaFields.includes(field)), false);
});

test("saving Google Ads does not change Meta settings and changing ID resets only Google verification", async () => {
  const lib = await loadSource("lib/marketing-settings.ts", { "@/lib/mongodb": async () => {}, "@/models/MarketingSettingsDB": {} });
  let change;
  const { PATCH } = await loadSource("app/api/admin/marketing/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => ({ id: owner.userId }) },
    "@/lib/marketing-settings": { ...lib, readProviderSettings: async () => ({ id: "AW-123456789", enabled: false, verifiedAt: null }) },
    "@/lib/db-transaction": { withDbTransaction: async fn => fn(null) },
    "@/lib/audit": { recordAudit: async () => {} },
    "@/lib/mongodb": async () => {},
    "@/models/MarketingSettingsDB": { init: async () => {}, updateOne: async () => {},
      findOneAndUpdate: async (_filter, update) => { change = update.$set; return { _id: ownEventId }; } },
  });
  const response = await PATCH(new NextRequest(origin + "/api/admin/marketing", { method: "PATCH", headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ action: "save", provider: "google-ads", id: "AW-123456789", expectedId: "AW-987654321", trackInviteClick: true }) }));
  assert.equal(response.status, 200);
  assert.equal(change.googleEnabled, false);
  assert.equal(change.googleVerifiedAt, null);
  assert.equal(Object.keys(change).some(key => key.startsWith("meta")), false);
});


test("organizer WhatsApp uses valid Brazilian mobile numbers and an encoded personalized message", async () => {
  const { OrganizerMobileSchema, formatBrazilianMobile, organizerWhatsAppUrl, organizerWhatsAppMessage } = await loadSource("lib/phone.ts", {});
  assert.equal(formatBrazilianMobile("11912345678"), "(11) 9 1234-5678");
  assert.equal(OrganizerMobileSchema.parse("(11) 9 1234-5678"), "11912345678");
  assert.equal(organizerWhatsAppUrl("+55 (11) 9 1234-5678"), "https://wa.me/5511912345678");
  const message = organizerWhatsAppMessage("Casamento de Ana & João", "José");
  const url = new URL(organizerWhatsAppUrl("11912345678", message));
  assert.equal(url.searchParams.get("text"), message);
  assert.ok(message.includes("José") && message.includes("Casamento de Ana & João"));
  assert.ok(!organizerWhatsAppMessage("Aniversário", "Convidado").includes("Meu nome é"));
  assert.ok(!organizerWhatsAppMessage("Aniversário").includes("undefined"));
  for (const invalid of ["123", "912345678", "(00) 9 1234-5678", "(11) 3456-7890", "(11) 8 1234-5678", "abc11912345678", "119123456789"]) {
    assert.equal(OrganizerMobileSchema.safeParse(invalid).success, false);
    assert.equal(organizerWhatsAppUrl(invalid), null);
  }
  assert.equal(organizerWhatsAppUrl(null), null);
});


test("expired invitation exposes only event name and closure flag, not private details", async () => {
  const visibility = await loadSource("lib/invitation-visibility.ts", {});
  const deadline = new Date("2026-01-01T00:00:00Z");
  assert.equal(visibility.confirmationDeadlinePassed(deadline, deadline.getTime() - 1), false);
  assert.equal(visibility.confirmationDeadlinePassed(deadline, deadline.getTime()), true);
  assert.equal(visibility.confirmationDeadlinePassed(null), false);
  const stored = { _id: ownEventId, eventName: "Celebração", rsvpDeadline: new Date(0), addressOfEvent: "Privado", dateOfEvent: "2026-01-01", timeOfEvent: "19:00", image: "secret", locationUrl: "secret", invitationPublished: { message: "Privado" } };
  const { GET } = await loadSource("app/api/rsvp/[eventId]/invitation/route.ts", {
    "@/lib/invitation-visibility": visibility,
    "@/lib/mongodb": async () => {},
    "@/lib/individual-invitations": { resolveInvitation: async () => ({ kind: "legacy" }) },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/lib/invitation-design": { invitationDesignForClient: () => assert.fail("must not read design") },
    "@/lib/organizer-public-contact": { getOrganizerPublicContact: async () => assert.fail("must not read contact") },
    "@/models/EventDB": { findOne: () => ({ select: () => ({ lean: async () => stored }) }) },
  });
  const result = await GET(new NextRequest(origin), { params: Promise.resolve({ eventId: ownEventId }) });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await result.json(), { _id: ownEventId, eventName: "Celebração", deadlinePassed: true });
});

test("expired guest gift list cannot be read or mutated", async () => {
  let authenticated = false;
  const { GET, POST } = await loadSource("app/api/rsvp/[eventId]/presentes/route.ts", {
    "@/lib/db-transaction": { withDbTransaction: async work => work({ fixtureTransaction: true }) },
    "@/lib/invitation-visibility": await loadSource("lib/invitation-visibility.ts", {}),
    "@/lib/rsvp-change-notification": { recordRSVPChanges: async () => assert.fail("must not notify for closed invitation") },
    "@/lib/gift-reservation-email": { sendGiftReservationEmail: async () => assert.fail("must not email for closed invitation") },
    "@/lib/mongodb": async () => {},
    "@/lib/gift-list": { giftIdSchema: loadPackage("zod").string(), readGiftList: async () => assert.fail("must not read gifts"), hasAvailableGift: {} },
    "@/lib/guest-auth": { getGuestSessionIdentity: async () => authenticated ? { accountId: otherEventId } : null },
    "@/lib/individual-invitations": { resolveInvitation: async () => ({ kind: "legacy" }), invitationMayUseEmail: () => true },
    "@/lib/billing": { isEventPublicationActive: async () => true },
    "@/lib/invitation-design": { invitationDesignForClient: () => ({ giftsEnabled: true }) },
    "@/models/EventDB": { findOne: () => ({ select: () => ({ lean: async () => ({ rsvpDeadline: new Date(0) }) }) }) },
    "@/models/GiftItemDB": { findOneAndUpdate: async () => assert.fail("must not update gifts") },
    "@/models/GuestAccountDB": {}, "@/models/RSVPDB": {},
  });
  const context = { params: Promise.resolve({ eventId: ownEventId }) };
  assert.equal((await GET(new NextRequest(origin), context)).status, 404);
  const reserve = () => POST(new NextRequest(origin, { headers: { origin, "Content-Type": "application/json" }, method: "POST", body: JSON.stringify({ id: ownEventId, action: "reserve" }) }), context);
  assert.equal((await reserve()).status, 401);
  authenticated = true;
  assert.equal((await reserve()).status, 404);
});

test("live billing balance is scoped to the authenticated organizer and version changes with credits", async () => {
  const { organizerBillingVersion } = await loadSource("lib/organizer-billing-version.ts", {});
  let scope = null;
  let credits = 2;
  let calls = 0;
  const { GET } = await loadSource("app/api/organizador/saldo/route.ts", {
    "next/server": { NextResponse, connection: async () => {} },
    "@/lib/mongodb": async () => {},
    "@/lib/organizer-auth": {
      getOrganizerScope: async () => scope,
      organizerAuthorizationError: () => NextResponse.json({ message: "unauthorized" }, { status: 401 }),
    },
    "@/lib/billing": { getBillingEntitlements: async id => {
      calls++;
      assert.equal(String(id), owner.organizationId);
      return { availableCredits: credits, creditOptions: [], subscriptionStatus: "inactive", subscription: null, monthlyUsage: { used: 0, limit: 0 }, publicationCreditCost: 1 };
    } },
    "@/lib/organizer-billing-version": { organizerBillingVersion },
  });
  const request = new NextRequest(origin + "/api/organizador/saldo?organizationId=" + otherOrganization);
  assert.equal((await GET(request)).status, 401);
  assert.equal(calls, 0);
  scope = owner;
  const response = await GET(request);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const first = await response.json();
  assert.equal(first.availableCredits, 2);
  assert.equal((await (await GET(request)).json()).version, first.version);
  credits = 5;
  const updated = await (await GET(request)).json();
  assert.equal(updated.availableCredits, 5);
  assert.notEqual(updated.version, first.version);
});


test("profile photo ownership is restricted to its own Cloudinary folder", async () => {
  const { managedProfilePhoto } = await loadSource("lib/profile-photo.ts", {"@/lib/admin-settings":{}});
  const photo = "https://res.cloudinary.com/demo/image/upload/v123/conviteplus/profiles/" + owner.userId + "/12345678-abcd-4321-abcd-123456789012.jpg";
  assert.ok(managedProfilePhoto(photo, owner.userId));
  assert.equal(managedProfilePhoto(photo, otherOrganization), null);
  assert.equal(managedProfilePhoto("https://lh3.googleusercontent.com/photo", owner.userId), null);
});


test("existing verified guest can sign in with a valid email code without losing profile fields", async () => {
  const account = { _id: new ObjectId(), active: true, emailVerified: true, email: "guest@example.com", name: "Convidado existente", googleSub: "linked-google" };
  let issued = 0;
  const { POST } = await loadSource("app/api/guest/auth/email/verify/route.ts", {
    "@/lib/ticketing/same-origin": await loadSource("lib/ticketing/same-origin.ts", {}),
    "@/lib/ticketing/request-body": await loadSource("lib/ticketing/request-body.ts", {}),
    "@/lib/auth-request-guard": { allowEmailAuth: async () => true },
    "@/lib/guest-auth": { accountNeedsMigration: row => !row.email || row.emailVerified !== true },
    "@/lib/guest-otp": { normalizeOtpEmail: value => value.trim().toLowerCase(), verifyOtp: async () => ({ ok: true }) },
    "@/lib/guest-email": { sendGuestWelcomeEmail: async () => assert.fail("Existing guests must not receive welcome email") },
    "@/lib/mongodb": async () => {},
    "@/models/GuestAccountDB": { findOne: () => ({ select: projection => {
      assert.equal(projection, "+googleSub");
      return account;
    } }) },
    "@/lib/session": { issueSession: async (_response, role, id) => { assert.equal(role, "guest"); assert.equal(id, String(account._id)); issued++; } },
  });
  const signIn = () => POST(new NextRequest(origin + "/api/guest/auth/email/verify", {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" },
    body: JSON.stringify({ email: account.email, code: "123456", purpose: "login" }),
  }));
  const response = await signIn();
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.account.emailVerified, true);
  assert.equal(result.account.name, account.name);
  assert.equal(result.account.migrationRequired, false);
  assert.equal(issued, 1);
  account.active = false;
  assert.equal((await signIn()).status, 403);
  assert.equal(issued, 1);
});


test("expired checkout closure checks the provider and preserves payments and history",async()=>{
  const order={_id:new ObjectId(ownEventId),organizationId:owner.organizationId,mode:"test",kind:"package",collectorId:"345",currency:"BRL",amountCents:2990,checkoutState:"ready",paymentState:"awaiting_payment",checkoutSlot:true,createdAt:new Date(Date.now()-3600000),checkoutExpiresAt:new Date(Date.now()-1000),providerResourceId:"pref-123"};
  let paid=false,providerFailed=false,providerExpired=true;
  const updates=[];
  const {closeUnpaidCheckout}=await loadSource("lib/checkout-closure.ts",{
    "@/models/CheckoutOrderDB":{findOne:filter=>({lean:async()=>{assert.equal(filter.organizationId,owner.organizationId);return order;}}),updateOne:async(filter,update)=>{updates.push({filter,update});return {matchedCount:1};}},
    "@/models/CheckoutChargeDB":{exists:async()=>false},
    "@/lib/mercado-pago-checkout":{getMercadoPagoCheckout:async()=>({connection:{token:"fixture",collectorId:"345"}})},
    "@/lib/mercado-pago-reconciliation":{recurringAgreement:{parse:x=>x}},
    "@/lib/mercado-pago":{mercadoPagoRequest:async(path,_token,init)=>{
      if(providerFailed)return new Response(null,{status:503});
      if(path.startsWith("/v1/payments/search?"))return Response.json({results:paid?[{external_reference:ownEventId,status:"approved"}]:[],paging:{total:paid?1:0}});
      assert.equal(path,"/checkout/preferences/pref-123");
      if(init?.method==="PUT")providerExpired=true;
      return Response.json({id:"pref-123",external_reference:ownEventId,collector_id:"345",expires:true,expiration_date_to:new Date(Date.now()+(providerExpired?-1000:60000)).toISOString()});
    }},
  });
  const close=()=>closeUnpaidCheckout(ownEventId,owner.organizationId,true);
  order.checkoutExpiresAt=new Date(Date.now()+60000);
  assert.equal((await close()).closed,false);
  order.checkoutExpiresAt=new Date(Date.now()-1000);
  paid=true;assert.equal((await close()).closed,false);
  paid=false;providerFailed=true;assert.equal((await close()).closed,false);
  assert.equal(updates.length,0);
  providerFailed=false;assert.equal((await close()).closed,true);
  assert.equal(updates[0].update.$set.paymentState,"canceled");
  assert.equal(updates[0].update.$unset.checkoutSlot,1);
  providerExpired=false;assert.equal((await close()).closed,true);
  assert.equal(providerExpired,true);
});


test("an old unissued monthly attempt is recovered by original payer or replaced without pretending a remote cancellation",async()=>{
  const order={_id:new ObjectId(ownEventId),organizationId:owner.organizationId,mode:"test",kind:"monthly",payerEmail:"old@example.com",collectorId:"345",currency:"BRL",amountCents:100,checkoutState:"uncertain",paymentState:"reconciliation_required",monthlySlot:true,checkoutSlot:true,createdAt:new Date(Date.now()-86400000),checkoutExpiresAt:new Date(Date.now()-3600000),updatedAt:new Date()};
  const updates=[];
  let unavailable=false,paid=false,found=false,status="pending";
  const {closeUnpaidCheckout}=await loadSource("lib/checkout-closure.ts",{
    "@/models/CheckoutOrderDB":{findOne:()=>({lean:async()=>order}),updateOne:async(filter,update)=>{updates.push({filter,update});return {matchedCount:1};}},
    "@/models/CheckoutChargeDB":{exists:async()=>paid},
    "@/lib/mercado-pago-checkout":{getMercadoPagoCheckout:async()=>({connection:{token:"fixture",collectorId:"345"}})},
    "@/lib/mercado-pago-reconciliation":{recurringAgreement:{parse:x=>x}},
    "@/lib/mercado-pago":{mercadoPagoRequest:async(path,_token,init)=>{
      if(unavailable)return new Response(null,{status:503});
      if(path.startsWith("/preapproval/search?")){
        assert.equal(new URL("https://api.mercadopago.com"+path).searchParams.get("payer_email"),"old@example.com");
        return Response.json({results:found?[{id:"agreement-123",external_reference:ownEventId}]:[],paging:{offset:0,total:found?1:0}});
      }
      if(path.startsWith("/authorized_payments/search?"))return Response.json({results:[],paging:{total:0}});
      assert.equal(path,"/preapproval/agreement-123");
      if(init?.method==="PUT")status="cancelled";
      return Response.json({id:"agreement-123",external_reference:ownEventId,collector_id:"345",status,last_modified:new Date().toISOString(),auto_recurring:{frequency:1,frequency_type:"months",currency_id:"BRL",transaction_amount:1}});
    }},
  });
  const replace=()=>closeUnpaidCheckout(ownEventId,owner.organizationId,false,true);
  paid=true;assert.equal((await replace()).closed,false);paid=false;
  unavailable=true;assert.equal((await closeUnpaidCheckout(ownEventId,owner.organizationId)).closed,false);
  assert.equal((await replace()).closed,true);
  assert.ok(updates.at(-1).update.$set.supersededAt instanceof Date);
  assert.equal(updates.at(-1).update.$set.paymentState,"reconciliation_required");
  order.checkoutUrl="https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=agreement-123";
  assert.equal((await replace()).closed,false);
  delete order.checkoutUrl;unavailable=false;
  assert.equal((await replace()).closed,true);
  assert.equal(updates.at(-1).update.$set.paymentState,"canceled");
  found=true;status="authorized";assert.equal((await replace()).closed,false);
  status="pending";assert.equal((await replace()).closed,true);
  assert.equal(status,"cancelled");
});


test("preference search recovers a legacy checkout ID even when summary omits the external reference",async()=>{
  const order={_id:new ObjectId(ownEventId),organizationId:owner.organizationId,mode:"test",kind:"package",collectorId:"345",currency:"BRL",amountCents:2990,checkoutState:"uncertain",paymentState:"awaiting_payment",checkoutSlot:true,createdAt:new Date(Date.now()-3600000),checkoutExpiresAt:new Date(Date.now()-1000),updatedAt:new Date()};
  const updates=[];let expired=false;
  const {closeUnpaidCheckout}=await loadSource("lib/checkout-closure.ts",{
    "@/models/CheckoutOrderDB":{findOne:()=>({lean:async()=>order}),updateOne:async(filter,update)=>{updates.push(update);return {matchedCount:1};}},
    "@/models/CheckoutChargeDB":{exists:async()=>false},
    "@/lib/mercado-pago-checkout":{getMercadoPagoCheckout:async()=>({connection:{token:"fixture",collectorId:"345"}})},
    "@/lib/mercado-pago-reconciliation":{recurringAgreement:{parse:x=>x}},
    "@/lib/mercado-pago":{mercadoPagoRequest:async(path,_token,init)=>{
      if(path.startsWith("/checkout/preferences/search?"))return Response.json({elements:[{id:"pref-123"}],total:1,next_offset:1});
      if(path.startsWith("/v1/payments/search?"))return Response.json({results:[],paging:{total:0}});
      assert.equal(path,"/checkout/preferences/pref-123");
      if(init?.method==="PUT")expired=true;
      return Response.json({id:"pref-123",external_reference:ownEventId,collector_id:"345",expires:true,expiration_date_to:new Date(Date.now()+(expired?-1000:60000)).toISOString()});
    }},
  });
  assert.equal((await closeUnpaidCheckout(ownEventId,owner.organizationId,false,true)).closed,true);
  assert.equal(expired,true);
  assert.equal(updates.at(-1).$set.providerResourceId,"pref-123");
});


test("a missing expired remote preference releases its slot only after verified empty searches",async()=>{
  const order={_id:new ObjectId(ownEventId),organizationId:owner.organizationId,mode:"test",kind:"package",collectorId:"345",currency:"BRL",amountCents:2990,checkoutState:"ready",paymentState:"expired",checkoutSlot:true,providerResourceId:"old-pref",checkoutUrl:"https://www.mercadopago.com.br/checkout?pref_id=old-pref",createdAt:new Date(Date.now()-86400000),checkoutExpiresAt:new Date(Date.now()-3600000),updatedAt:new Date()};
  let paid=false,updates=0,remoteStatus=404;
  const {closeUnpaidCheckout}=await loadSource("lib/checkout-closure.ts",{
    "@/models/CheckoutOrderDB":{findOne:()=>({lean:async()=>order}),updateOne:async(filter,update)=>{updates++;assert.equal(update.$unset.checkoutSlot,1);return {matchedCount:1};}},
    "@/models/CheckoutChargeDB":{exists:async()=>false},
    "@/lib/mercado-pago-checkout":{getMercadoPagoCheckout:async()=>({connection:{token:"fixture",collectorId:"345"}})},
    "@/lib/mercado-pago-reconciliation":{recurringAgreement:{parse:x=>x}},
    "@/lib/mercado-pago":{mercadoPagoRequest:async(path)=>{
      if(path.startsWith("/checkout/preferences/search?"))return Response.json({elements:[],total:0,next_offset:null});
      if(path.startsWith("/v1/payments/search?"))return Response.json({results:paid?[{external_reference:ownEventId,status:"approved"}]:[],paging:{total:paid?1:0}});
      assert.equal(path,"/checkout/preferences/old-pref");
      return new Response(null,{status:remoteStatus});
    }},
  });
  const replace=()=>closeUnpaidCheckout(ownEventId,owner.organizationId,false,true);
  remoteStatus=503;assert.equal((await replace()).closed,false);
  remoteStatus=404;paid=true;assert.equal((await replace()).closed,false);
  assert.equal(updates,0);
  paid=false;assert.equal((await replace()).closed,true);
  assert.equal(updates,1);
});
