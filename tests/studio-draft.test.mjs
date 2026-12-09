import assert from "node:assert/strict";
import { test } from "vitest";
import { studioContentFingerprint, studioSnapshot } from "@/lib/studio-draft-snapshot";
import { studioDraftPayload, canRecoverLocalDraft } from "@/lib/studio-draft-client";
import { studioDraftWriteSchema } from "@/lib/studio-draft-schema";
import { DEFAULT_INVITATION_DESIGN } from "@/lib/invitation-design";

const event = { eventName: "Evento publicado", dateOfEvent: "2035-06-12", timeOfEvent: "16:00", addressOfEvent: "Rua do teste, 12", city: "São Paulo", state: "SP", image: "/images/logo.png", published: true, invitationVersion: 4, invitationPublished: DEFAULT_INVITATION_DESIGN };
const gift = { _id: "111111111111111111111111", name: "Presente", quantity: 3, received: 0, reservations: [], order: 0 };

test("studio fingerprints change for live content, visibility, design and gift metadata", () => {
  const baseline = studioContentFingerprint(event, [gift]);
  for (const change of [{ eventName: "Outro nome" }, { published: false }, { invitationVersion: 5 }, { invitationPublished: { ...DEFAULT_INVITATION_DESIGN, message: "Novo texto" } }]) {
    assert.notEqual(studioContentFingerprint({ ...event, ...change }, [gift]), baseline);
  }
  assert.notEqual(studioContentFingerprint(event, [{ ...gift, name: "Outro presente" }]), baseline);
  assert.notEqual(studioContentFingerprint(event, [{ ...gift, quantity: 4 }]), baseline);
});

test("RSVP writes, gift reservations and object key order do not invalidate private editing", () => {
  const baseline = studioContentFingerprint(event, [gift]);
  assert.equal(studioContentFingerprint({ ...event, guestQuotaGuard: 12, updatedAt: new Date(), guests: ["Convidado"] }, [{ ...gift, received: 1, reservations: [{ accountId: "somebody" }] }]), baseline);
  assert.equal(studioContentFingerprint(Object.fromEntries(Object.entries(event).reverse()), [gift]), baseline);
  assert.equal(studioContentFingerprint(event, [gift, { ...gift, _id: "222222222222222222222222", order: 1 }]), studioContentFingerprint(event, [{ ...gift, _id: "222222222222222222222222", order: 1 }, gift]));
});

test("private draft payload excludes local image bytes and guest reservation metadata", () => {
  const draft = studioSnapshot(event, [gift]);
  draft.image = "data:image/png;base64,private-local-photo"; draft.localCoverPending = true;
  draft.gifts[0].reserved = 2; draft.gifts[0].received = 1;
  const payload = studioDraftPayload(draft);
  assert.equal(payload.image, ""); assert.equal(payload.localCoverPending, true);
  assert.equal("reserved" in payload.gifts[0], false); assert.equal("received" in payload.gifts[0], false);
  assert.equal(draft.gifts[0].reserved, 2, "serialization must not mutate the editor");
});

test("local recovery only replaces the matching server draft generation", () => {
  const remote = { version: 4, baseFingerprint: "a".repeat(64), snapshot: studioSnapshot(event, []) };
  assert.equal(canRecoverLocalDraft({ draftVersion: 4, baseFingerprint: remote.baseFingerprint }, remote), true);
  assert.equal(canRecoverLocalDraft({ draftVersion: 3, baseFingerprint: remote.baseFingerprint }, remote), false);
  assert.equal(canRecoverLocalDraft({ draftVersion: 4, baseFingerprint: "b".repeat(64) }, remote), false);
  assert.equal(canRecoverLocalDraft({}, { ...remote, version: 0, snapshot: null }), true);
  assert.equal(canRecoverLocalDraft({}, remote), false);
});

test("private draft schema accepts incomplete text but rejects unmanaged data URLs and extra authority", () => {
  const snapshot = studioSnapshot(event, [gift]);
  snapshot.eventName = ""; snapshot.dateOfEvent = ""; snapshot.timeOfEvent = "";
  const payload = { version: 0, baseFingerprint: "a".repeat(64), snapshot: studioDraftPayload(snapshot) };
  assert.equal(studioDraftWriteSchema.safeParse(payload).success, true);
  assert.equal(studioDraftWriteSchema.safeParse({ ...payload, organizationId: "forged" }).success, false);
  assert.equal(studioDraftWriteSchema.safeParse({ ...payload, snapshot: { ...payload.snapshot, published: true } }).success, false);
  assert.equal(studioDraftWriteSchema.safeParse({ ...payload, snapshot: { ...payload.snapshot, image: "data:image/png;base64,secret" } }).success, false);
  assert.equal(studioDraftWriteSchema.safeParse({ ...payload, snapshot: { ...payload.snapshot, locationUrl: "javascript:alert(1)" } }).success, false);
});
