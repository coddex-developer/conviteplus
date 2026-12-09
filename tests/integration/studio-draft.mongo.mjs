import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { securityModuleLoader } from "../helpers/security-module-loader.mjs";

const load = securityModuleLoader({ "lib/mongodb.ts": { default: async () => mongoose, __esModule: true } });
const model = name => load("models/" + name + ".ts").default;

test("Mongo studio draft isolation, publication, concurrent edits and restoration", { timeout: 180000 }, async t => {
  const uri = process.env.TICKETING_CI_MONGO_URI;
  assert.ok(uri, "Use the disposable local replica set");
  const target = new URL(uri);
  assert.equal(target.protocol, "mongodb:"); assert.equal(target.hostname, "127.0.0.1"); assert.equal(target.port, "27017");
  assert.equal(target.pathname, "/"); assert.equal(target.username, ""); assert.equal(target.password, "");
  assert.equal(target.searchParams.get("replicaSet"), "rs0");
  for (const key of target.searchParams.keys()) assert.ok(["replicaSet", "directConnection"].includes(key));
  await mongoose.connect(uri, { dbName: "studio_draft_ci_" + new mongoose.Types.ObjectId(), serverSelectionTimeoutMS: 10000 });
  try {
    const service = load("lib/organizer-studio-draft.ts"), organizer = load("lib/organizer-events.ts");
    const { DEFAULT_INVITATION_DESIGN: design } = load("lib/invitation-design.ts");
    const User = model("UserDB"), Org = model("OrganizationDB"), Member = model("OrganizationMemberDB"), Event = model("EventDB"), Gift = model("GiftItemDB"), Draft = model("InvitationDraftDB"), Revision = model("InvitationRevisionDB");
    for (const current of Object.values(mongoose.models)) { await current.createCollection(); await current.init(); }
    const fields = { eventName: "Evento original", dateOfEvent: "2035-06-12", timeOfEvent: "16:00", addressOfEvent: "Rua do teste, 12", city: "São Paulo", state: "SP", image: "/images/logo.png", locationUrl: "", allowCompanions: false, maxCompanionsPerGuest: null, allowRsvpChanges: true, allowOpenList: true, companionPolicy: "anyone", companionNotice: "", rsvpDeadline: null };
    async function fixture() {
      const userId = new mongoose.Types.ObjectId(), organizationId = new mongoose.Types.ObjectId();
      await User.create({ _id: userId, login: `${userId}@example.invalid`, name: "CI organizer", role: "organizer", active: true, emailVerifiedAt: new Date() });
      await Org.create({ _id: organizationId, name: "CI organization", active: true });
      await Member.create({ userId, organizationId, role: "owner", active: true });
      const event = await Event.create({ ...fields, organizationId, published: true, invitationVersion: 0, invitationDraft: design, invitationPublished: design });
      const gift = await Gift.create({ eventId: event._id, name: "Presente original", quantity: 2, reservations: [{ accountId: new mongoose.Types.ObjectId(), guestName: "Convidado sintético" }] });
      const scope = { userId, organizationId };
      const state = await service.readOrganizerStudioDraft(scope, String(event._id));
      return { scope, event, gift, state, id: String(event._id) };
    }
    const save = (f, state, snapshot = { ...state.current, eventName: "Rascunho privado" }) => service.saveOrganizerStudioDraft(f.scope, f.id, { version: state.version, baseFingerprint: state.baseFingerprint, snapshot });

    await t.test("autosave never mutates the public event, gifts, credits or invitation revisions", async () => {
      const f = await fixture(); const before = await Event.findById(f.id).lean();
      const saved = await save(f, f.state); assert.equal(saved.version, 1);
      const after = await Event.findById(f.id).lean();
      for (const key of ["eventName", "image", "dateOfEvent", "invitationVersion", "published", "invitationPublished", "billingGrant"]) assert.deepEqual(after[key], before[key]);
      assert.equal((await Gift.findById(f.gift._id)).name, "Presente original");
      assert.equal((await Gift.findById(f.gift._id)).reservations.length, 1);
      assert.equal(await Revision.countDocuments({ eventId: f.id }), 0);
      const state = await service.readOrganizerStudioDraft(f.scope, f.id);
      assert.equal(state.snapshot.eventName, "Rascunho privado"); assert.equal(state.current.eventName, "Evento original");
      assert.equal(state.published, true); assert.equal(state.current.gifts[0].reserved, 1);
      assert.equal((await Draft.findOne({ eventId: f.id }).lean()).snapshot.gifts[0].reserved, undefined, "display counters do not become private content");
    });

    await t.test("concurrent tabs have one winner and never overwrite the other silently", async () => {
      const f = await fixture();
      const outcomes = await Promise.allSettled([save(f, f.state, { ...f.state.current, eventName: "Editor A" }), save(f, f.state, { ...f.state.current, eventName: "Editor B" })]);
      assert.equal(outcomes.filter(result => result.status === "fulfilled").length, 1);
      const rejected = outcomes.find(result => result.status === "rejected"); assert.ok(rejected.reason instanceof service.StudioDraftConflict);
      assert.equal((await Draft.findOne({ eventId: f.id })).version, 1);
    });

    await t.test("basic event changes invalidate a draft even when invitationVersion is unchanged", async () => {
      const f = await fixture(); await save(f, f.state);
      const state = await service.readOrganizerStudioDraft(f.scope, f.id);
      await Event.updateOne({ _id: f.id }, { $set: { eventName: "Atualização de outra tela" } });
      await assert.rejects(save(f, state), error => error.code === "PUBLICATION_CHANGED");
      const conflict = await service.readOrganizerStudioDraft(f.scope, f.id);
      assert.equal(conflict.conflict, true); assert.equal(conflict.snapshot.eventName, "Rascunho privado");
      assert.equal(conflict.current.eventName, "Atualização de outra tela");
    });

    await t.test("discard keeps a monotonic revision, restores current content and rejects stale tabs", async () => {
      const f = await fixture(); const saved = await save(f, f.state);
      await service.discardOrganizerStudioDraft(f.scope, f.id, saved.version);
      const restored = await service.readOrganizerStudioDraft(f.scope, f.id);
      assert.equal(restored.snapshot, null); assert.equal(restored.version, 2);
      await save(f, restored);
      await assert.rejects(service.saveOrganizerStudioDraft(f.scope, f.id, { version: saved.version, baseFingerprint: saved.baseFingerprint, snapshot: f.state.current }), error => error.code === "DRAFT_CHANGED");
      assert.equal((await Event.findById(f.id)).eventName, "Evento original");
    });

    await t.test("explicit publication atomically consumes the private draft and preserves reserved gifts", async () => {
      const f = await fixture(); const saved = await save(f, f.state);
      const updated = await organizer.updateOrganizerStudioEvent(f.scope, f.id, { ...fields, eventName: "Novo conteúdo publicado" }, design, f.state.current.gifts, 0, true, { version: saved.version, baseFingerprint: saved.baseFingerprint });
      assert.equal(updated.version, 1); assert.equal(updated.event.eventName, "Novo conteúdo publicado");
      const state = await service.readOrganizerStudioDraft(f.scope, f.id);
      assert.equal(state.snapshot, null); assert.equal(state.conflict, false); assert.equal(state.version, 2);
      assert.equal((await Gift.findById(f.gift._id)).reservations.length, 1);
      assert.equal(await Revision.countDocuments({ eventId: f.id, action: "publish" }), 1);
    });

    await t.test("a reserved gift cannot be removed at publication and the private draft survives rollback", async () => {
      const f = await fixture(); const saved = await save(f, f.state, { ...f.state.current, gifts: [] });
      await assert.rejects(organizer.updateOrganizerStudioEvent(f.scope, f.id, { ...fields, eventName: "Não deve publicar" }, design, [], 0, true, { version: saved.version, baseFingerprint: saved.baseFingerprint }), organizer.StudioGiftConflictError);
      assert.equal((await Event.findById(f.id)).eventName, "Evento original");
      assert.ok((await Draft.findOne({ eventId: f.id })).snapshot); assert.equal(await Revision.countDocuments({ eventId: f.id }), 0);
    });

    await t.test("foreign organizations, deactivated identities and ticket events cannot write a studio draft", async () => {
      const f = await fixture(), foreign = await fixture();
      assert.equal(await service.readOrganizerStudioDraft(foreign.scope, f.id), null);
      assert.equal(await service.saveOrganizerStudioDraft(foreign.scope, f.id, { version: 0, baseFingerprint: f.state.baseFingerprint, snapshot: f.state.current }), null);
      await User.updateOne({ _id: f.scope.userId }, { $set: { active: false } });
      assert.equal(await save(f, f.state), null); assert.equal(await Draft.countDocuments({ eventId: f.id }), 0);
      await Event.updateOne({ _id: foreign.id }, { $set: { ticketingMode: true } });
      assert.equal(await service.readOrganizerStudioDraft(foreign.scope, foreign.id), null);
    });
  } finally { await mongoose.connection.dropDatabase(); await mongoose.disconnect(); }
});
