import type { ClientSession, Types } from "mongoose";
import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import { claimEventImages } from "@/lib/managed-event-images";
import { recordAudit } from "@/lib/audit";
import { studioContentFingerprint, studioSnapshot } from "@/lib/studio-draft-snapshot";
import type { StudioDraft, StudioDraftState } from "@/lib/studio-draft-types";
import { studioDraftPayload } from "@/lib/studio-draft-client";
import EventDB from "@/models/EventDB";
import GiftItemDB from "@/models/GiftItemDB";
import InvitationDraftDB from "@/models/InvitationDraftDB";
import UserDB from "@/models/UserDB";
import OrganizationDB from "@/models/OrganizationDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";

type Scope = { userId: Types.ObjectId; organizationId: Types.ObjectId };
export class StudioDraftConflict extends Error {
  constructor(public code: "DRAFT_CHANGED" | "PUBLICATION_CHANGED" = "DRAFT_CHANGED") {
    super(code === "PUBLICATION_CHANGED"
      ? "O conteúdo publicado mudou. Confira a versão atual antes de continuar."
      : "O rascunho mudou em outra sessão. Recarregue para preservar as alterações.");
  }
}

async function initialize() { await dbConnect(); await InvitationDraftDB.init(); }
async function current(scope: Scope, id: string, session?: ClientSession) {
  const event = await EventDB.findOne({ _id: id, organizationId: scope.organizationId, archivedAt: null, ticketingMode: { $ne: true } }).session(session ?? null).lean();
  if (!event) return null;
  const gifts = await GiftItemDB.find({ eventId: event._id }).sort({ order: 1, _id: 1 }).session(session ?? null).lean();
  return { event, gifts, fingerprint: studioContentFingerprint(event, gifts), snapshot: studioSnapshot(event, gifts) };
}

export async function lockOrganizerStudioDraftScope(scope: Scope, id: string, session: ClientSession) {
  // The privacy closeout writes this same identity before deleting its drafts.
  const user = await UserDB.updateOne({ _id: scope.userId, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }, { $inc: { privacyGuard: 1 } }, { session });
  if (!user.matchedCount || !await OrganizationMemberDB.exists({ userId: scope.userId, organizationId: scope.organizationId, active: true }).session(session)
    || !await OrganizationDB.exists({ _id: scope.organizationId, active: true }).session(session)) return false;
  const event = await EventDB.updateOne({ _id: id, organizationId: scope.organizationId, archivedAt: null, ticketingMode: { $ne: true } }, { $inc: { guestQuotaGuard: 1 } }, { session });
  return event.matchedCount === 1;
}

export async function readOrganizerStudioDraft(scope: Scope, id: string): Promise<StudioDraftState | null> {
  await initialize();
  const source = await current(scope, id);
  if (!source) return null;
  const draft = await InvitationDraftDB.findOne({ eventId: id, organizationId: scope.organizationId }).lean();
  const counts = new Map(source.gifts.map(gift => [String(gift._id), { reserved: gift.reservations?.length ?? 0, received: gift.received ?? 0 }]));
  const withCounts = (value: StudioDraft): StudioDraft => ({ ...value,
    gifts: value.gifts.map(gift => ({ ...gift, ...counts.get(gift.id ?? "") })),
  });
  return {
    version: Number(draft?.version ?? 0), baseFingerprint: draft?.snapshot ? draft.baseFingerprint : source.fingerprint,
    currentFingerprint: source.fingerprint, invitationVersion: Number(source.event.invitationVersion ?? 0),
    updatedAt: draft?.snapshot ? draft.updatedAt?.toISOString() ?? null : null, conflict: Boolean(draft?.snapshot && draft.baseFingerprint !== source.fingerprint),
    snapshot: draft?.snapshot ? withCounts(draft.snapshot) : null, current: withCounts(source.snapshot), published: source.event.published !== false,
  };
}

export async function saveOrganizerStudioDraft(scope: Scope, id: string, input: {
  version: number; baseFingerprint: string; snapshot: StudioDraft; rebase?: boolean;
}) {
  await initialize();
  return withDbTransaction(async session => {
    if (!await lockOrganizerStudioDraftScope(scope, id, session)) return null;
    const source = await current(scope, id, session);
    if (!source) return null;
    const existing = await InvitationDraftDB.findOne({ eventId: id, organizationId: scope.organizationId }).session(session).lean();
    if (Number(existing?.version ?? 0) !== input.version) throw new StudioDraftConflict();
    if (input.baseFingerprint !== source.fingerprint || existing?.snapshot && existing.baseFingerprint !== source.fingerprint && !input.rebase) throw new StudioDraftConflict("PUBLICATION_CHANGED");
    const snapshot = studioDraftPayload(input.snapshot);
    await claimEventImages(snapshot, { type: "organization", id: String(scope.organizationId) }, id, session);
    const version = input.version + 1;
    await InvitationDraftDB.findOneAndUpdate({ eventId: id, organizationId: scope.organizationId }, { $set: {
      version, baseFingerprint: source.fingerprint, snapshot, updatedBy: scope.userId,
    } }, { upsert: true, session, runValidators: true });
    return { version, baseFingerprint: source.fingerprint, updatedAt: new Date().toISOString() };
  });
}

export async function discardOrganizerStudioDraft(scope: Scope, id: string, version: number) {
  await initialize();
  return withDbTransaction(async session => {
    if (!await lockOrganizerStudioDraftScope(scope, id, session)) return null;
    const existing = await InvitationDraftDB.findOne({ eventId: id, organizationId: scope.organizationId }).session(session).lean();
    if (Number(existing?.version ?? 0) !== version) throw new StudioDraftConflict();
    // Keep a monotonic revision even after discard: an old tab must never match
    // a newly-created draft with a recycled version (the ABA problem).
    if (existing) await InvitationDraftDB.updateOne({ _id: existing._id, version }, {
      $set: { snapshot: null, updatedBy: scope.userId }, $inc: { version: 1 },
    }, { session });
    await recordAudit({ actorId: scope.userId, organizationId: scope.organizationId, role: "organizer", resourceId: id, action: "event.studio_discard" }, session);
    return { discarded: true };
  });
}
