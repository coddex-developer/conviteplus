import assert from "node:assert/strict";
import { test } from "vitest";
import { canSelectEventForDeletion } from "../features/events/domain/event-deletion";

test("deletion remains available for invitations and explicitly eligible ticket drafts", () => {
  assert.equal(canSelectEventForDeletion({ published: true }), true);
  assert.equal(canSelectEventForDeletion({ ticketingMode: true, published: false, canDeleteTicketDraft: true }), true);
  assert.equal(canSelectEventForDeletion({ ticketingMode: true, published: false }), false);
  assert.equal(canSelectEventForDeletion({ ticketingMode: true, published: false, canDeleteTicketDraft: false }), false);
  assert.equal(canSelectEventForDeletion({ ticketingMode: true, published: true, canDeleteTicketDraft: true }), false);
  assert.equal(canSelectEventForDeletion({ ticketingMode: true, canDeleteTicketDraft: true }), false);
});
