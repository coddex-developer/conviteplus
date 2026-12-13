import { TICKET_CREATION_PAUSED, TICKET_CREATION_MESSAGE } from "@/lib/ticketing/creation-availability";
import { createHash } from "node:crypto";
import type { Types } from "mongoose";
import EventDB from "@/models/EventDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import OrganizerEventCopyDB from "@/models/OrganizerEventCopyDB";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { requireEventCapacity } from "@/lib/billing";
import { requireTicketEventCapacity } from "@/lib/ticketing/event-quota";
import { eventSlug } from "@/lib/event-slug";
import { claimEventImages } from "@/lib/managed-event-images";
import { invitationDesignForClient } from "@/lib/invitation-design";
import { validateEventSchedule } from "@/lib/event-schedule";
import { EventCopyError, eventCopyFields, type CopyEventInput } from "../domain/event-copy";

type Scope = { organizationId: Types.ObjectId; userId: Types.ObjectId };
export async function duplicateOrganizerEvent(scope: Scope, sourceId: string, input: CopyEventInput) {
  await OrganizerEventCopyDB.init();
  const fingerprint = createHash("sha256").update(JSON.stringify([String(scope.userId), input.eventName, input.dateOfEvent, input.timeOfEvent])).digest("hex");
  const receiptFilter = { organizationId: scope.organizationId, sourceEventId: sourceId, nonce: input.nonce };
  async function run() {
    return withDbTransaction(async session => {
      const source = await EventDB.findOne({ _id: sourceId, organizationId: scope.organizationId }).session(session).lean();
      if (!source) throw new EventCopyError("Evento não encontrado.", "NOT_FOUND", 404);
      if (source.ticketingMode && !await OrganizationMemberDB.exists({ ...scope, active: true, role: "owner" }).session(session)) throw new EventCopyError("Evento não encontrado.", "NOT_FOUND", 404);
      const receipt = await OrganizerEventCopyDB.findOne(receiptFilter).session(session).lean();
      if (receipt) {
        if (String(receipt.actorId) !== String(scope.userId) || receipt.fingerprint !== fingerprint) throw new EventCopyError("A solicitação mudou. Feche e abra a duplicação para criar outro rascunho.", "IDEMPOTENCY_CONFLICT", 409);
        if (!await EventDB.exists({ _id: receipt.copiedEventId, organizationId: scope.organizationId }).session(session)) throw new EventCopyError("O rascunho desta solicitação foi removido. Inicie uma nova duplicação.", "COPY_REMOVED", 409);
        return { id: String(receipt.copiedEventId), replayed: true };
      }
      if (source.ticketingMode && TICKET_CREATION_PAUSED) throw new EventCopyError(TICKET_CREATION_MESSAGE, "TICKETING_COMING_SOON", 403);
      const scheduleIssue = validateEventSchedule(input);
      if (scheduleIssue) throw new EventCopyError(scheduleIssue.message, "INVALID_SCHEDULE", 400);
      if (source.ticketingMode) await requireTicketEventCapacity(scope.organizationId, session);
      else await requireEventCapacity(scope.organizationId, session);
      const fields = eventCopyFields(source, input);
      const design = !source.ticketingMode ? invitationDesignForClient(source.invitationPublished ?? source.invitationDraft) : undefined;
      const copy = new EventDB({ ...fields, organizationId: scope.organizationId, ...(design ? { invitationDraft: design } : {}) });
      copy.slug = eventSlug(copy.eventName, String(copy._id));
      await claimEventImages({ fields, design }, { type: "organization", id: String(scope.organizationId) }, String(copy._id), session);
      await copy.save({ session });
      await OrganizerEventCopyDB.create([{ ...receiptFilter, actorId: scope.userId, fingerprint, copiedEventId: copy._id, expiresAt: new Date(Date.now() + 30 * 86400000) }], { session });
      await recordAudit({ actorId: scope.userId, organizationId: scope.organizationId, role: "organizer", resourceId: copy._id, action: "event.duplicate", reason: `Cópia do evento ${String(source._id)}` }, session);
      return { id: String(copy._id), replayed: false };
    });
  }
  try { return await run(); } catch (error) {
    // A simultaneous identical request may win the unique receipt index. The
    // second transaction reads that receipt; changed input remains a conflict.
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) return run();
    throw error;
  }
}
