import { test as base, expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { MongoClient, ObjectId, type Db, type Document } from "mongodb";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { StudioDraft, StudioDraftState } from "../../lib/studio-draft-types";
import { studioDraftPayload } from "../../lib/studio-draft-client";

const origin = "http://127.0.0.1:3100";
const ciSecret = "ci-only-not-a-real-secret-0123456789";

function isolatedDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || process.env.JWT_SECRET !== ciSecret) throw Error("Isolated CI required");
  const target = new URL(uri);
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" ||
      target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) throw Error("Refusing non-local database");
  return new MongoClient(uri);
}

type StudioFixture = {
  db: Db; eventId: ObjectId; organizationId: ObjectId; userId: ObjectId; giftId: ObjectId; chargeId: ObjectId;
  api: string; editor: string; originalName: string; storageKey: string; invitationToken: string;
  baseline: { event: Document; gift: Document; charge: Document };
};

const test = base.extend<{ studio: StudioFixture }>({
  studio: async ({ context }, runFixture, info) => {
    const client = isolatedDatabase();
    const eventId = new ObjectId(), organizationId = new ObjectId(), userId = new ObjectId(), giftId = new ObjectId(), chargeId = new ObjectId();
    const accountId = new ObjectId(), token = randomBytes(32).toString("base64url");
    const originalName = `Convite Studio ${info.project.name} ${eventId.toHexString().slice(-6)}`;
    let connected = false;
    try {
      await client.connect(); connected = true;
      const db = client.db(), now = new Date(), expiresAt = new Date(now.getTime() + 3600000);
      const settings = await db.collection("adminsettingsdbs").findOne({ key: "primary" });
      const mode = settings?.mercadoPagoTestMode === true ? "test" : "production";
      await db.collection("organizationdbs").insertOne({ _id: organizationId, name: "Studio isolated fixture", active: true, createdAt: now });
      await db.collection("userdbs").insertOne({ _id: userId, name: "Organizador sintético", login: `studio-${userId}@example.invalid`, role: "organizer", active: true, emailVerifiedAt: now, emailNotificationsEnabled: false, createdAt: now });
      await db.collection("organizationmemberdbs").insertOne({ organizationId, userId, role: "owner", active: true });
      await db.collection("sessiondbs").insertOne({ role: "organizer", subjectId: userId, organizationId, tokenHash: createHash("sha256").update(token).digest("hex"), authenticatedAt: now, createdAt: now, expiresAt });
      // Synthetic approved state in the disposable DB; no provider or real purchase.
      await db.collection("checkoutchargedbs").insertOne({ _id: chargeId, organizationId, checkoutId: new ObjectId(), mode, status: "approved", providerPaymentId: `ci-studio-${chargeId}`, packageCreditGrant: 3, packageCreditConsumed: 1, peoplePerEvent: 20, refundedAmountCents: 0 });
      const design = { template: "onda-de-seda", message: "Mensagem pública original.", opening: "none", effect: "none", giftsEnabled: true };
      await db.collection("eventdbs").insertOne({
        _id: eventId, organizationId, eventName: originalName, dateOfEvent: "2035-06-12", timeOfEvent: "16:00", addressOfEvent: "Jardim sintético", city: "Brasília", state: "DF", image: "/images/logo.png",
        locationUrl: "", published: true, archivedAt: null, ticketingMode: false, localCoverPending: false, guestQuotaGuard: 0,
        billingGrant: { kind: "package", chargeId, peoplePerEvent: 20, mode, status: "active" },
        invitationVersion: 0, invitationDraft: design, invitationPublished: design, guests: [],
        allowOpenList: true, allowRsvpChanges: true, allowCompanions: false, maxCompanionsPerGuest: null, companionPolicy: "none", companionNotice: "", rsvpDeadline: null, emailNotificationsEnabled: false,
      });
      await db.collection("eventpublicationdbs").insertOne({ eventId, organizationId, chargeId, kind: "package", mode, peoplePerEvent: 20, status: "active", creditsConsumed: 1, creditAllocations: [{ creditChargeId: chargeId, credits: 1 }], activatedAt: now });
      await db.collection("giftitemdbs").insertOne({ _id: giftId, eventId, name: "Presente público original", description: "Uma lembrança", quantity: 3, received: 0, order: 0, url: "", image: "", kind: "physical", pixKey: "", pixQr: "", pixCopyPaste: "", suggestedAmount: 0, reservations: [{ _id: new ObjectId(), accountId, guestName: "Pessoa sintética" }], receivedFrom: [], createdAt: now, updatedAt: now });
      await context.addCookies([{ name: "conviteplus_organizer_session", value: token, url: origin, httpOnly: true, sameSite: "Lax" }]);
      const baseline = { event: (await db.collection("eventdbs").findOne({ _id: eventId }))!, gift: (await db.collection("giftitemdbs").findOne({ _id: giftId }))!, charge: (await db.collection("checkoutchargedbs").findOne({ _id: chargeId }))! };
      await runFixture({ db, eventId, organizationId, userId, giftId, chargeId, baseline, originalName,
        api: `/api/organizador/eventos/${eventId}/studio`, editor: `/organizador/eventos/${eventId}/editar`,
        storageKey: `conviteplus:invitation-draft:${organizationId}:${eventId}`,
        invitationToken: createHmac("sha256", ciSecret).update("conviteplus:event-invitation:" + eventId).digest("base64url"),
      });
    } finally {
      // Stop this fixture's autosave before removing only its own records.
      await Promise.all(context.pages().map(page => page.close()));
      if (connected) {
        const db = client.db();
        for (const name of ["invitationdraftdbs", "invitationrevisiondbs", "giftitemdbs", "eventpublicationdbs", "rsvpdbs", "billingledgerdbs", "emailnotificationdbs"]) await db.collection(name).deleteMany({ eventId });
        await db.collection("auditlogdbs").deleteMany({ organizationId, resourceId: eventId });
        await db.collection("eventdbs").deleteOne({ _id: eventId, organizationId });
        await db.collection("checkoutchargedbs").deleteOne({ _id: chargeId, organizationId });
        await db.collection("notificationoutboxdbs").deleteMany({ organizationId });
        await db.collection("sessiondbs").deleteMany({ subjectId: userId, organizationId });
        await db.collection("organizationmemberdbs").deleteMany({ userId, organizationId });
        await db.collection("userdbs").deleteOne({ _id: userId });
        await db.collection("organizationdbs").deleteOne({ _id: organizationId });
      }
      await client.close();
    }
  },
});

async function readDraft(api: APIRequestContext, fixture: StudioFixture): Promise<StudioDraftState> {
  const response = await api.get(fixture.api);
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}
async function putDraft(api: APIRequestContext, fixture: StudioFixture, state: StudioDraftState, snapshot: StudioDraft) {
  const response = await api.put(fixture.api, { headers: { Origin: origin }, data: { version: state.version, baseFingerprint: state.baseFingerprint, snapshot: studioDraftPayload(snapshot) } });
  expect(response.status(), await response.text()).toBe(200);
  return response.json() as Promise<{ version: number; baseFingerprint: string }>;
}
async function openDetails(page: Page, fixture: StudioFixture) {
  await page.goto(fixture.editor);
  await expect(page.getByRole("button", { name: "Começar do zero", exact: true })).toBeEnabled();
  await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Evento/ }).click();
  await expect(page.getByRole("textbox", { name: "Nome do evento", exact: true })).toBeVisible();
}
async function expectSaved(page: Page, fixture: StudioFixture, name: string) {
  await expect.poll(async () => (await fixture.db.collection("invitationdraftdbs").findOne({ eventId: fixture.eventId }))?.snapshot?.eventName, { timeout: 15000 }).toBe(name);
  await expect(page.locator("[data-studio-draft-toolbar]").getByRole("status")).toContainText("Rascunho salvo às");
}
async function expectPublicUnchanged(page: Page, fixture: StudioFixture) {
  const event = await fixture.db.collection("eventdbs").findOne({ _id: fixture.eventId });
  // The transaction's guard counter/timestamp can advance; public content cannot.
  for (const key of ["eventName", "image", "dateOfEvent", "timeOfEvent", "addressOfEvent", "city", "state", "published", "invitationVersion", "invitationDraft", "invitationPublished", "billingGrant", "guests"]) expect(event?.[key], key).toEqual(fixture.baseline.event[key]);
  expect(await fixture.db.collection("giftitemdbs").findOne({ _id: fixture.giftId })).toEqual(fixture.baseline.gift);
  expect(await fixture.db.collection("checkoutchargedbs").findOne({ _id: fixture.chargeId })).toEqual(fixture.baseline.charge);
  expect(await fixture.db.collection("invitationrevisiondbs").countDocuments({ eventId: fixture.eventId })).toBe(0);
  expect(await fixture.db.collection("billingledgerdbs").countDocuments({ organizationId: fixture.organizationId })).toBe(0);
  const publicResponse = await page.request.get(`/api/rsvp/${fixture.eventId}/invitation`, { headers: { "X-Invitation-Token": fixture.invitationToken } });
  expect(publicResponse.status(), await publicResponse.text()).toBe(200);
  expect((await publicResponse.json()).eventName).toBe(fixture.originalName);
}
function publicPayload(state: StudioDraftState) {
  const snapshot = studioDraftPayload(state.snapshot ?? state.current);
  return {
    eventName: snapshot.eventName, dateOfEvent: snapshot.dateOfEvent, timeOfEvent: snapshot.timeOfEvent, addressOfEvent: snapshot.addressOfEvent, city: snapshot.city, state: snapshot.state, image: snapshot.image,
    locationUrl: snapshot.locationUrl, localCoverPending: false, allowCompanions: snapshot.allowCompanions, maxCompanionsPerGuest: snapshot.maxCompanionsPerGuest,
    allowRsvpChanges: snapshot.allowRsvpChanges, allowOpenList: snapshot.allowOpenList, companionPolicy: snapshot.companionPolicy, companionNotice: snapshot.companionNotice, rsvpDeadline: null,
    design: { ...snapshot.design, attentionMessage: snapshot.attentionMessage }, gifts: snapshot.gifts,
    invitationVersion: state.invitationVersion, draftVersion: state.version, baseFingerprint: state.baseFingerprint, publishDesign: true,
  };
}

test("private autosave survives reload and undo/redo; only explicit publication applies event and gifts", async ({ page, studio }) => {
  test.setTimeout(120000);
  const initial = await readDraft(page.request, studio);
  await putDraft(page.request, studio, initial, { ...initial.current, eventName: "Primeiro rascunho privado", gifts: initial.current.gifts.map(gift => ({ ...gift, name: "Presente editado no rascunho" })) });
  await expectPublicUnchanged(page, studio);
  await openDetails(page, studio);
  const name = page.getByRole("textbox", { name: "Nome do evento", exact: true });
  await expect(name).toHaveValue("Primeiro rascunho privado");
  await name.fill("Texto recuperado após recarregar");
  await expectSaved(page, studio, "Texto recuperado após recarregar");
  await openDetails(page, studio);
  await expect(name).toHaveValue("Texto recuperado após recarregar");
  await name.fill("Edição pronta para publicação");
  await page.getByRole("region", { name: "Evento", exact: true }).focus();
  await page.keyboard.press("Control+z");
  await expect(name).toHaveValue("Texto recuperado após recarregar");
  await page.keyboard.press("Control+Shift+z");
  await expect(name).toHaveValue("Edição pronta para publicação");
  await expectSaved(page, studio, "Edição pronta para publicação");
  await expectPublicUnchanged(page, studio);
  await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Revisar/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Salvar como rascunho", exact: true })).toHaveCount(0);
  await expectPublicUnchanged(page, studio);
  await page.getByRole("button", { name: "Atualizar convite", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/organizador/eventos/${studio.eventId}$`));
  const event = await studio.db.collection("eventdbs").findOne({ _id: studio.eventId });
  expect(event).toMatchObject({ eventName: "Edição pronta para publicação", published: true, invitationVersion: 1 });
  const gift = await studio.db.collection("giftitemdbs").findOne({ _id: studio.giftId });
  expect(gift?.name).toBe("Presente editado no rascunho");
  expect(gift?.reservations).toEqual(studio.baseline.gift.reservations);
  expect((await readDraft(page.request, studio)).snapshot).toBeNull();
  expect(await studio.db.collection("invitationrevisiondbs").countDocuments({ eventId: studio.eventId, action: "publish" })).toBe(1);
  expect(await studio.db.collection("checkoutchargedbs").findOne({ _id: studio.chargeId })).toEqual(studio.baseline.charge);
  expect(await studio.db.collection("billingledgerdbs").countDocuments({ organizationId: studio.organizationId })).toBe(0);
});

test("new invitation goes directly to the credit quote and exposes API validation errors", async ({ page, studio }) => {
  test.setTimeout(90000);
  const state = await readDraft(page.request, studio);
  const draft = { ...state.current, occasionSelected: true, templateSelected: true, gifts: [], locationUrl: "", localCoverPending: false };
  const storageKey = `conviteplus:invitation-draft:${studio.organizationId}:new`;
  await page.addInitScript(({ key, snapshot }) => {
    if (location.pathname.endsWith("/novo")) localStorage.setItem(key, JSON.stringify({ draft: snapshot, step: 7, furthestStep: 7, flowVersion: 2 }));
  }, { key: storageKey, snapshot: draft });

  let creates = 0, publishes = 0;
  await page.route("**/api/organizador/eventos", async route => {
    if (route.request().method() !== "POST") return route.continue();
    creates += 1;
    if (creates === 1) {
      return route.fulfill({ status: 400, json: { message: "Confira os dados do evento.", issues: [{ path: ["locationUrl"], message: "Informe uma URL válida do Google Maps" }] } });
    }
    return route.fulfill({ status: 201, json: { event: { _id: String(studio.eventId) } } });
  });
  await page.route("**/api/organizador/checkout?eventId=*", route => route.fulfill({ status: 200, json: {
    event: { eventName: draft.eventName, published: false, localCoverPending: false },
    entitlements: { availableCredits: 5, publicationCreditCost: 2, publicationAllowed: true, existingPublicationRight: false, benefitKind: "package", subscriptionStatus: "none", subscription: null, monthlyUsage: { used: 0, limit: null }, message: "" },
  } }));
  await page.route(`**/api/organizador/eventos/${studio.eventId}`, async route => {
    if (route.request().method() !== "PATCH") return route.continue();
    publishes += 1;
    expect(route.request().postDataJSON()).toMatchObject({ published: true, benefitKind: "package", expectedPublicationCreditCost: 2 });
    return route.fulfill({ status: 200, json: { event: { _id: String(studio.eventId), published: true } } });
  });

  await page.goto("/organizador/eventos/novo?modalidade=convite");
  const publish = page.getByRole("button", { name: "Publicar convite", exact: true });
  await expect(publish).toBeEnabled();
  await publish.click();
  await expect(page.locator("[data-studio-error]")).toContainText("Google Maps");
  await expect(page.getByRole("region", { name: "Evento", exact: true })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Link do Google Maps" })).toBeFocused();
  expect(publishes).toBe(0);
  await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Revisar/ }).click();
  await publish.click();
  const quote = page.getByRole("dialog");
  await expect(quote.getByText("Saldo após publicar", { exact: true })).toBeVisible();
  await expect(quote.getByRole("button", { name: "Confirmar publicação", exact: true })).toBeEnabled();
  await expect(quote.getByRole("button", { name: "Voltar à edição", exact: true })).toBeVisible();
  await expect(quote.getByText("Como deseja finalizar o convite?", { exact: true })).toHaveCount(0);
  expect(creates).toBe(2);
  expect(publishes).toBe(0);
  await quote.getByRole("button", { name: "Confirmar publicação", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/organizador/eventos/${studio.eventId}import { test as base, expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { MongoClient, ObjectId, type Db, type Document } from "mongodb";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import type { StudioDraft, StudioDraftState } from "../../lib/studio-draft-types";
import { studioDraftPayload } from "../../lib/studio-draft-client";

const origin = "http://127.0.0.1:3100";
const ciSecret = "ci-only-not-a-real-secret-0123456789";

function isolatedDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || process.env.JWT_SECRET !== ciSecret) throw Error("Isolated CI required");
  const target = new URL(uri);
  if (target.protocol !== "mongodb:" || target.hostname !== "127.0.0.1" || target.port !== "27017" ||
      target.pathname !== "/conviteplus_ci_browser" || target.username || target.password) throw Error("Refusing non-local database");
  return new MongoClient(uri);
}

type StudioFixture = {
  db: Db; eventId: ObjectId; organizationId: ObjectId; userId: ObjectId; giftId: ObjectId; chargeId: ObjectId;
  api: string; editor: string; originalName: string; storageKey: string; invitationToken: string;
  baseline: { event: Document; gift: Document; charge: Document };
};

const test = base.extend<{ studio: StudioFixture }>({
  studio: async ({ context }, runFixture, info) => {
    const client = isolatedDatabase();
    const eventId = new ObjectId(), organizationId = new ObjectId(), userId = new ObjectId(), giftId = new ObjectId(), chargeId = new ObjectId();
    const accountId = new ObjectId(), token = randomBytes(32).toString("base64url");
    const originalName = `Convite Studio ${info.project.name} ${eventId.toHexString().slice(-6)}`;
    let connected = false;
    try {
      await client.connect(); connected = true;
      const db = client.db(), now = new Date(), expiresAt = new Date(now.getTime() + 3600000);
      const settings = await db.collection("adminsettingsdbs").findOne({ key: "primary" });
      const mode = settings?.mercadoPagoTestMode === true ? "test" : "production";
      await db.collection("organizationdbs").insertOne({ _id: organizationId, name: "Studio isolated fixture", active: true, createdAt: now });
      await db.collection("userdbs").insertOne({ _id: userId, name: "Organizador sintético", login: `studio-${userId}@example.invalid`, role: "organizer", active: true, emailVerifiedAt: now, emailNotificationsEnabled: false, createdAt: now });
      await db.collection("organizationmemberdbs").insertOne({ organizationId, userId, role: "owner", active: true });
      await db.collection("sessiondbs").insertOne({ role: "organizer", subjectId: userId, organizationId, tokenHash: createHash("sha256").update(token).digest("hex"), authenticatedAt: now, createdAt: now, expiresAt });
      // Synthetic approved state in the disposable DB; no provider or real purchase.
      await db.collection("checkoutchargedbs").insertOne({ _id: chargeId, organizationId, checkoutId: new ObjectId(), mode, status: "approved", providerPaymentId: `ci-studio-${chargeId}`, packageCreditGrant: 3, packageCreditConsumed: 1, peoplePerEvent: 20, refundedAmountCents: 0 });
      const design = { template: "onda-de-seda", message: "Mensagem pública original.", opening: "none", effect: "none", giftsEnabled: true };
      await db.collection("eventdbs").insertOne({
        _id: eventId, organizationId, eventName: originalName, dateOfEvent: "2035-06-12", timeOfEvent: "16:00", addressOfEvent: "Jardim sintético", city: "Brasília", state: "DF", image: "/images/logo.png",
        locationUrl: "", published: true, archivedAt: null, ticketingMode: false, localCoverPending: false, guestQuotaGuard: 0,
        billingGrant: { kind: "package", chargeId, peoplePerEvent: 20, mode, status: "active" },
        invitationVersion: 0, invitationDraft: design, invitationPublished: design, guests: [],
        allowOpenList: true, allowRsvpChanges: true, allowCompanions: false, maxCompanionsPerGuest: null, companionPolicy: "none", companionNotice: "", rsvpDeadline: null, emailNotificationsEnabled: false,
      });
      await db.collection("eventpublicationdbs").insertOne({ eventId, organizationId, chargeId, kind: "package", mode, peoplePerEvent: 20, status: "active", creditsConsumed: 1, creditAllocations: [{ creditChargeId: chargeId, credits: 1 }], activatedAt: now });
      await db.collection("giftitemdbs").insertOne({ _id: giftId, eventId, name: "Presente público original", description: "Uma lembrança", quantity: 3, received: 0, order: 0, url: "", image: "", kind: "physical", pixKey: "", pixQr: "", pixCopyPaste: "", suggestedAmount: 0, reservations: [{ _id: new ObjectId(), accountId, guestName: "Pessoa sintética" }], receivedFrom: [], createdAt: now, updatedAt: now });
      await context.addCookies([{ name: "conviteplus_organizer_session", value: token, url: origin, httpOnly: true, sameSite: "Lax" }]);
      const baseline = { event: (await db.collection("eventdbs").findOne({ _id: eventId }))!, gift: (await db.collection("giftitemdbs").findOne({ _id: giftId }))!, charge: (await db.collection("checkoutchargedbs").findOne({ _id: chargeId }))! };
      await runFixture({ db, eventId, organizationId, userId, giftId, chargeId, baseline, originalName,
        api: `/api/organizador/eventos/${eventId}/studio`, editor: `/organizador/eventos/${eventId}/editar`,
        storageKey: `conviteplus:invitation-draft:${organizationId}:${eventId}`,
        invitationToken: createHmac("sha256", ciSecret).update("conviteplus:event-invitation:" + eventId).digest("base64url"),
      });
    } finally {
      // Stop this fixture's autosave before removing only its own records.
      await Promise.all(context.pages().map(page => page.close()));
      if (connected) {
        const db = client.db();
        for (const name of ["invitationdraftdbs", "invitationrevisiondbs", "giftitemdbs", "eventpublicationdbs", "rsvpdbs", "billingledgerdbs", "emailnotificationdbs"]) await db.collection(name).deleteMany({ eventId });
        await db.collection("auditlogdbs").deleteMany({ organizationId, resourceId: eventId });
        await db.collection("eventdbs").deleteOne({ _id: eventId, organizationId });
        await db.collection("checkoutchargedbs").deleteOne({ _id: chargeId, organizationId });
        await db.collection("notificationoutboxdbs").deleteMany({ organizationId });
        await db.collection("sessiondbs").deleteMany({ subjectId: userId, organizationId });
        await db.collection("organizationmemberdbs").deleteMany({ userId, organizationId });
        await db.collection("userdbs").deleteOne({ _id: userId });
        await db.collection("organizationdbs").deleteOne({ _id: organizationId });
      }
      await client.close();
    }
  },
});

async function readDraft(api: APIRequestContext, fixture: StudioFixture): Promise<StudioDraftState> {
  const response = await api.get(fixture.api);
  expect(response.status(), await response.text()).toBe(200);
  return response.json();
}
async function putDraft(api: APIRequestContext, fixture: StudioFixture, state: StudioDraftState, snapshot: StudioDraft) {
  const response = await api.put(fixture.api, { headers: { Origin: origin }, data: { version: state.version, baseFingerprint: state.baseFingerprint, snapshot: studioDraftPayload(snapshot) } });
  expect(response.status(), await response.text()).toBe(200);
  return response.json() as Promise<{ version: number; baseFingerprint: string }>;
}
async function openDetails(page: Page, fixture: StudioFixture) {
  await page.goto(fixture.editor);
  await expect(page.getByRole("button", { name: "Começar do zero", exact: true })).toBeEnabled();
  await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Evento/ }).click();
  await expect(page.getByRole("textbox", { name: "Nome do evento", exact: true })).toBeVisible();
}
async function expectSaved(page: Page, fixture: StudioFixture, name: string) {
  await expect.poll(async () => (await fixture.db.collection("invitationdraftdbs").findOne({ eventId: fixture.eventId }))?.snapshot?.eventName, { timeout: 15000 }).toBe(name);
  await expect(page.locator("[data-studio-draft-toolbar]").getByRole("status")).toContainText("Rascunho salvo às");
}
async function expectPublicUnchanged(page: Page, fixture: StudioFixture) {
  const event = await fixture.db.collection("eventdbs").findOne({ _id: fixture.eventId });
  // The transaction's guard counter/timestamp can advance; public content cannot.
  for (const key of ["eventName", "image", "dateOfEvent", "timeOfEvent", "addressOfEvent", "city", "state", "published", "invitationVersion", "invitationDraft", "invitationPublished", "billingGrant", "guests"]) expect(event?.[key], key).toEqual(fixture.baseline.event[key]);
  expect(await fixture.db.collection("giftitemdbs").findOne({ _id: fixture.giftId })).toEqual(fixture.baseline.gift);
  expect(await fixture.db.collection("checkoutchargedbs").findOne({ _id: fixture.chargeId })).toEqual(fixture.baseline.charge);
  expect(await fixture.db.collection("invitationrevisiondbs").countDocuments({ eventId: fixture.eventId })).toBe(0);
  expect(await fixture.db.collection("billingledgerdbs").countDocuments({ organizationId: fixture.organizationId })).toBe(0);
  const publicResponse = await page.request.get(`/api/rsvp/${fixture.eventId}/invitation`, { headers: { "X-Invitation-Token": fixture.invitationToken } });
  expect(publicResponse.status(), await publicResponse.text()).toBe(200);
  expect((await publicResponse.json()).eventName).toBe(fixture.originalName);
}
function publicPayload(state: StudioDraftState) {
  const snapshot = studioDraftPayload(state.snapshot ?? state.current);
  return {
    eventName: snapshot.eventName, dateOfEvent: snapshot.dateOfEvent, timeOfEvent: snapshot.timeOfEvent, addressOfEvent: snapshot.addressOfEvent, city: snapshot.city, state: snapshot.state, image: snapshot.image,
    locationUrl: snapshot.locationUrl, localCoverPending: false, allowCompanions: snapshot.allowCompanions, maxCompanionsPerGuest: snapshot.maxCompanionsPerGuest,
    allowRsvpChanges: snapshot.allowRsvpChanges, allowOpenList: snapshot.allowOpenList, companionPolicy: snapshot.companionPolicy, companionNotice: snapshot.companionNotice, rsvpDeadline: null,
    design: { ...snapshot.design, attentionMessage: snapshot.attentionMessage }, gifts: snapshot.gifts,
    invitationVersion: state.invitationVersion, draftVersion: state.version, baseFingerprint: state.baseFingerprint, publishDesign: true,
  };
}

test("private autosave survives reload and undo/redo; only explicit publication applies event and gifts", async ({ page, studio }) => {
  test.setTimeout(120000);
  const initial = await readDraft(page.request, studio);
  await putDraft(page.request, studio, initial, { ...initial.current, eventName: "Primeiro rascunho privado", gifts: initial.current.gifts.map(gift => ({ ...gift, name: "Presente editado no rascunho" })) });
  await expectPublicUnchanged(page, studio);
  await openDetails(page, studio);
  const name = page.getByRole("textbox", { name: "Nome do evento", exact: true });
  await expect(name).toHaveValue("Primeiro rascunho privado");
  await name.fill("Texto recuperado após recarregar");
  await expectSaved(page, studio, "Texto recuperado após recarregar");
  await openDetails(page, studio);
  await expect(name).toHaveValue("Texto recuperado após recarregar");
  await name.fill("Edição pronta para publicação");
  await page.getByRole("region", { name: "Evento", exact: true }).focus();
  await page.keyboard.press("Control+z");
  await expect(name).toHaveValue("Texto recuperado após recarregar");
  await page.keyboard.press("Control+Shift+z");
  await expect(name).toHaveValue("Edição pronta para publicação");
  await expectSaved(page, studio, "Edição pronta para publicação");
  await expectPublicUnchanged(page, studio);
  await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Revisar/ }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Salvar como rascunho", exact: true })).toHaveCount(0);
  await expectPublicUnchanged(page, studio);
  await page.getByRole("button", { name: "Atualizar convite", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/organizador/eventos/${studio.eventId}$`));
  const event = await studio.db.collection("eventdbs").findOne({ _id: studio.eventId });
  expect(event).toMatchObject({ eventName: "Edição pronta para publicação", published: true, invitationVersion: 1 });
  const gift = await studio.db.collection("giftitemdbs").findOne({ _id: studio.giftId });
  expect(gift?.name).toBe("Presente editado no rascunho");
  expect(gift?.reservations).toEqual(studio.baseline.gift.reservations);
  expect((await readDraft(page.request, studio)).snapshot).toBeNull();
  expect(await studio.db.collection("invitationrevisiondbs").countDocuments({ eventId: studio.eventId, action: "publish" })).toBe(1);
  expect(await studio.db.collection("checkoutchargedbs").findOne({ _id: studio.chargeId })).toEqual(studio.baseline.charge);
  expect(await studio.db.collection("billingledgerdbs").countDocuments({ organizationId: studio.organizationId })).toBe(0);
});

));
  expect(publishes).toBe(1);
  expect(await studio.db.collection("checkoutchargedbs").findOne({ _id: studio.chargeId })).toEqual(studio.baseline.charge);
});

test("autosave serializes an in-flight edit and sends the newer text with the next CAS version", async ({ page, studio }) => {
  test.setTimeout(90000);
  await openDetails(page, studio);
  let release = () => {}, signalCommitted = () => {};
  const held = new Promise<void>(resolve => { release = resolve; });
  const committed = new Promise<void>(resolve => { signalCommitted = resolve; });
  let intercepted = false, firstStatus = 0;
  const versions: number[] = [];
  await page.route(studio.api, async route => {
    if (route.request().method() !== "PUT") { await route.continue(); return; }
    versions.push(route.request().postDataJSON().version);
    if (intercepted) { await route.continue(); return; }
    intercepted = true;
    const response = await route.fetch();
    firstStatus = response.status();
    signalCommitted();
    await held;
    await route.fulfill({ response });
  });
  try {
    const name = page.getByRole("textbox", { name: "Nome do evento", exact: true });
    await name.fill("Primeira edição em trânsito");
    await committed;
    expect(firstStatus).toBe(200);
    await name.fill("Segunda edição preservada");
    await expect(name).toHaveValue("Segunda edição preservada");
    release();
    await expectSaved(page, studio, "Segunda edição preservada");
    expect(versions).toEqual([0, 1]);
    expect((await readDraft(page.request, studio)).version).toBe(2);
    await expectPublicUnchanged(page, studio);
  } finally { release(); await page.unroute(studio.api); }
});

test("failed initial loading and an unavailable local photo preserve text and CAS recovery", async ({ page, studio }) => {
  const initial = await readDraft(page.request, studio);
  const localCopy = JSON.stringify({
    draft: { ...initial.current, eventName: "Texto local aguardando conexão", localCoverPending: true, image: "" },
    flowVersion: 2, step: 2, furthestStep: 7,
    invitationVersion: initial.invitationVersion,
    draftVersion: initial.version, baseFingerprint: initial.baseFingerprint,
  });
  await page.addInitScript(({ key, value }) => {
    window.indexedDB.open = () => { throw new DOMException("Synthetic photo storage failure", "InvalidStateError"); };
    // Seed only this browser's first load. Reconnection must recover the copy
    // left by the application, never a fixture written again after reload.
    if (!sessionStorage.getItem(`${key}:fixture-seeded`)) {
      localStorage.setItem(key, value);
      sessionStorage.setItem(`${key}:fixture-seeded`, "true");
    }
  }, { key: studio.storageKey, value: localCopy });
  let failRead = true;
  await page.route(studio.api, async route => {
    if (failRead && route.request().method() === "GET") {
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({
        code: "UNAVAILABLE", message: "Falha sintética ao carregar o rascunho. Reconecte para continuar.",
      }) });
    } else await route.continue();
  });
  await page.goto(studio.editor);
  const toolbar = page.locator("[data-studio-draft-toolbar]");
  await expect(toolbar.getByRole("alert").filter({ hasText: "Falha sintética ao carregar" })).toBeVisible();
  await expect(toolbar.getByRole("button", { name: "Começar do zero", exact: true })).toBeDisabled();
  await expect(page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Evento/ })).toBeDisabled();
  expect(await page.evaluate(key => localStorage.getItem(key), studio.storageKey)).toBe(localCopy);
  expect((await readDraft(page.request, studio)).snapshot).toBeNull();
  failRead = false;
  await toolbar.getByRole("button", { name: "Reconectar salvamento", exact: true }).click();
  await expect(toolbar.getByRole("button", { name: "Começar do zero", exact: true })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: "Nome do evento", exact: true })).toHaveValue("Texto local aguardando conexão");
  await expect(page.getByRole("alert").filter({ hasText: "O texto do rascunho foi recuperado" })).toBeVisible();
  await expectSaved(page, studio, "Texto local aguardando conexão");
  const recovered = await readDraft(page.request, studio);
  expect(recovered.snapshot).toMatchObject({ eventName: "Texto local aguardando conexão", localCoverPending: true, image: "" });
  expect(recovered.baseFingerprint).toBe(initial.baseFingerprint);
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null")?.draftVersion, studio.storageKey)).toBe(recovered.version);
  const copyAfterRecovery = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null"), studio.storageKey);
  expect(copyAfterRecovery).toMatchObject({ draft: { eventName: "Texto local aguardando conexão", localCoverPending: true, image: "" }, baseFingerprint: initial.baseFingerprint });
  await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Imagens/ }).click();
  await expect(page.getByRole("alert").filter({ hasText: "A imagem local não está disponível neste navegador" })).toBeVisible();
  await expectPublicUnchanged(page, studio);
});

test("failed saves preserve input; real conflicts preserve the local copy across a newer publication", async ({ page, studio }) => {
  test.setTimeout(120000);
  await openDetails(page, studio);
  let failOnce = true;
  await page.route(studio.api, async route => {
    if (failOnce && route.request().method() === "PUT") {
      failOnce = false;
      await route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ code: "UNAVAILABLE", message: "Falha sintética no salvamento. Tente novamente." }) });
    } else await route.continue();
  });
  const name = page.getByRole("textbox", { name: "Nome do evento", exact: true });
  await name.fill("Texto mantido durante a falha");
  await expect(page.locator("[data-studio-draft-toolbar]").getByRole("alert")).toContainText("Falha sintética");
  await expect(name).toHaveValue("Texto mantido durante a falha");
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null")?.draft?.eventName, studio.storageKey)).toBe("Texto mantido durante a falha");
  await expectPublicUnchanged(page, studio);
  await page.keyboard.press("Control+s");
  await expectSaved(page, studio, "Texto mantido durante a falha");
  await page.unroute(studio.api);
  const remote = await readDraft(page.request, studio);
  await putDraft(page.request, studio, remote, { ...remote.snapshot!, eventName: "Publicação da outra sessão" });
  await name.fill("Minha edição local em conflito");
  await expect(page.locator("[data-studio-draft-toolbar]").getByRole("status")).toHaveText("Rascunho alterado em outra sessão");
  await expect(name).toHaveValue("Minha edição local em conflito");
  await expect(page.getByRole("button", { name: "Começar do zero", exact: true })).toBeEnabled();
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? "null")?.draft?.eventName, studio.storageKey)).toBe("Minha edição local em conflito");
  expect((await readDraft(page.request, studio)).snapshot?.eventName).toBe("Publicação da outra sessão");
  const remoteState = await readDraft(page.request, studio);
  const published = await page.request.patch(studio.api, { headers: { Origin: origin }, data: publicPayload(remoteState) });
  expect(published.status(), await published.text()).toBe(200);
  await openDetails(page, studio);
  await expect(name).toHaveValue("Publicação da outra sessão");
  await expect(page.getByRole("button", { name: "Baixar cópia anterior deste navegador", exact: true })).toHaveCount(0);
  const backup = await page.evaluate(key => JSON.parse(localStorage.getItem(`${key}:recovery`) ?? "null"), studio.storageKey);
  expect(backup?.draft.eventName).toBe("Minha edição local em conflito");
  expect((await studio.db.collection("eventdbs").findOne({ _id: studio.eventId }))?.eventName).toBe("Publicação da outra sessão");
});

test("simple text editors preserve private formatting and scroll with their content", async ({ page, studio }) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await openDetails(page, studio);
  const editor = page.getByRole("textbox", { name: "Mensagem aos convidados (opcional)", exact: true });
  const toolbar = page.getByRole("toolbar", { name: "Formatação do texto", exact: true }).first();
  await expect(toolbar.getByRole("button")).toHaveCount(4);
  for (const name of ["Negrito", "Itálico", "Sublinhado", "Riscado"]) {
    await expect(toolbar.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await expect(toolbar).toHaveCSS("position", "static");
  await expect(page.getByRole("button", { name: "Mais opções de formatação" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Prévia desktop" })).toHaveCount(0);
  await editor.click();
  await editor.evaluate(node => {
    const range = document.createRange(); range.selectNodeContents(node);
    const selection = window.getSelection(); selection?.removeAllRanges(); selection?.addRange(range);
  });
  await toolbar.getByRole("button", { name: "Negrito", exact: true }).click();
  await expect(editor.locator("strong")).toHaveText("Mensagem pública original.");
  await expect.poll(async () => (await studio.db.collection("invitationdraftdbs").findOne({ eventId: studio.eventId }))?.snapshot?.design?.messageRich?.content?.[0]?.content?.[0]?.marks?.some((mark: { type: string }) => mark.type === "bold"), { timeout: 15000 }).toBe(true);
  await expectPublicUnchanged(page, studio);
  await openDetails(page, studio);
  await expect(editor.locator("strong")).toHaveText("Mensagem pública original.");
  expect(errors).toEqual([]);
});

test("studio uses available visual height when a mobile field receives focus", async ({ page, studio }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDetails(page, studio);
  await page.getByRole("textbox", { name: "Nome do evento", exact: true }).focus();
  // Simulate the height reduction from the OS keyboard. Actual iOS keyboard
  // behaviour still requires a physical-device check.
  await page.setViewportSize({ width: 390, height: 430 });
  await expect(page.locator("body")).toHaveClass(/studio-keyboard-open/);
  const navigation = page.locator(".studio-navigation");
  await expect(navigation).toBeVisible();
  await expect.poll(async () => {
    const box = await navigation.boundingBox();
    return !!box && box.y >= 0 && box.y + box.height <= 431;
  }).toBe(true);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true);
  await page.getByRole("textbox", { name: "Nome do evento", exact: true }).blur();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("body")).not.toHaveClass(/studio-keyboard-open/);
  await expect(page.locator("[data-shell-topbar]")).toBeVisible();
});

test("restart is explicit, persistent and preserves published event and reserved gifts", async ({ page, studio }) => {
  test.setTimeout(120000);
  const initial = await readDraft(page.request, studio);
  const saved = await putDraft(page.request, studio, initial, { ...initial.current, eventName: "Rascunho para descartar" });
  await openDetails(page, studio);
  const name = page.getByRole("textbox", { name: "Nome do evento", exact: true });
  const restart = page.getByRole("button", { name: "Começar do zero", exact: true });
  await expect(name).toHaveValue("Rascunho para descartar");
  await restart.click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(name).toHaveValue("Rascunho para descartar");
  await restart.click();
  await page.getByRole("dialog").getByRole("button", { name: "Limpar e recomeçar", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator('[aria-current="step"]')).toContainText("Ocasião");
  await expect(page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Evento/ })).toBeDisabled();
  const restarted = await readDraft(page.request, studio);
  expect(restarted.snapshot).toMatchObject({ eventName: "", occasionSelected: false, templateSelected: false, image: "", gifts: [expect.objectContaining({ id: studio.giftId.toString() })] });
  expect(restarted.version).toBeGreaterThan(saved.version);
  const stale = await page.request.put(studio.api, { headers: { Origin: origin }, data: { version: saved.version, baseFingerprint: saved.baseFingerprint, snapshot: studioDraftPayload(initial.current) } });
  expect(stale.status()).toBe(409);
  await expectPublicUnchanged(page, studio);
  await page.reload();
  await expect(restart).toBeEnabled();
  await expect(page.locator('[aria-current="step"]')).toContainText("Ocasião");
  await expect(page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Evento/ })).toBeDisabled();
});

test("compact studio keeps navigation visible and aligns models on desktop and mobile", async ({ page, context, studio }, info) => {
  test.setTimeout(120000);
  await auditStudio(page, context, studio, info.project.name === "desktop" ? 1440 : 320, name => info.outputPath(name));
});

async function auditStudio(page: Page, context: BrowserContext, fixture: StudioFixture, width: number, output: (name: string) => string) {
  await page.setViewportSize({ width, height: 1000 });
  for (const theme of ["light", "dark"] as const) {
    await context.addCookies([{ name: "cp_app_theme", value: theme, url: origin, sameSite: "Lax" }]);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
    await openDetails(page, fixture);
    await expect(page.locator("#invitation-studio-dateOfEvent")).toHaveAccessibleName("Escolha a data do evento: 12/06/2035");
    const editor = page.locator(".studio-workspace > form");
    await expect(editor).toBeVisible();
    await expect(page.getByRole("button", { name: "Visualizar convite", exact: true })).toHaveCount(0);
    await expect(page.locator(".studio-heading")).toHaveCount(0);
    await expect(page.locator("[data-studio-draft-toolbar] details")).toHaveCount(0);
    const nav = page.locator(".studio-navigation"), stage = page.locator(".studio-stage-content");
    const before = await nav.boundingBox();
    expect(before).not.toBeNull();
    await stage.evaluate(node => { node.scrollTop = node.scrollHeight; });
    expect(await nav.boundingBox()).toEqual(before);
    expect(before!.y + before!.height).toBeLessThanOrEqual(1001);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Modelo/ }).click();
    await page.getByRole("combobox", { name: "Filtro de modelos" }).selectOption("all");
    const thumbnails = page.locator(".studio-template-thumbnail");
    await expect(thumbnails.first()).toBeVisible();
    const sizes = await thumbnails.evaluateAll(nodes => nodes.map(node => ({ width: node.clientWidth, height: node.clientHeight })));
    expect(sizes.length).toBeGreaterThan(1);
    expect(Math.max(...sizes.map(size => size.width)) - Math.min(...sizes.map(size => size.width))).toBeLessThanOrEqual(1);
    expect(Math.max(...sizes.map(size => size.height)) - Math.min(...sizes.map(size => size.height))).toBeLessThanOrEqual(1);
    await page.getByRole("list", { name: "Etapas do convite" }).getByRole("button", { name: /Evento/ }).click();
    const audit = await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    await writeFile(output(`studio-${width}-${theme}-axe.json`), JSON.stringify(audit.violations, null, 2));
    expect(audit.violations.map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => ({ target: node.target, html: node.html, summary: node.failureSummary })) })), `${theme} at ${width}`).toEqual([]);
    await page.screenshot({ path: output(`studio-${width}-${theme}.png`), fullPage: true });
  }
}
