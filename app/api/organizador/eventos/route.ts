import { TICKET_CREATION_PAUSED, TICKET_CREATION_MESSAGE } from "@/lib/ticketing/creation-availability";
import { ImageOwnershipError } from "@/lib/managed-event-images";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { ticketValue } from "@/lib/ticketing/settings";
import { BillingError, EventPlanLimitError } from "@/lib/billing";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { EventSchema, validOrganizerImage } from "@/lib/event-schema";
import { invitationDesignSchema } from "@/lib/invitation-design";
import { featureEnabled } from "@/lib/feature-flags";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { createOrganizerEvent, InvalidEventScheduleError, listOrganizerEvents, MissingCompanionNoticeError } from "@/lib/organizer-events";
import { z } from "zod";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import { deleteManagedCloudinaryImage } from "@/lib/cloudinary-assets";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import IndividualInvitationDB from "@/models/IndividualInvitationDB";
import InvitationRevisionDB from "@/models/InvitationRevisionDB";
import InvitationDraftDB from "@/models/InvitationDraftDB";
import GiftItemDB from "@/models/GiftItemDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { giftInput } from "@/lib/gift-list";
import { blockedTicketDraftIds, removeTicketDraftConfiguration } from "@/features/events/server/ticket-draft-deletion";

class EventDeletionConflict extends Error {}

const BulkDelete = z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(100) }).strict();

const CreateEvent = EventSchema.omit({ published: true }).extend({
  image: EventSchema.shape.image.refine(validOrganizerImage, { message: "Informe um link HTTPS de imagem." }),
  design: invitationDesignSchema.optional(),
  ticketingMode: z.literal(true).optional(),
  localCoverPending: z.boolean().optional(),
  gifts: z.array(giftInput).max(100).optional().default([]),
}).strict();

async function handleGET(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();

    const before = request.nextUrl.searchParams.get("antes") ?? undefined;
    if (before && !mongoose.isObjectIdOrHexString(before)) {
      return NextResponse.json({ message: "Cursor de paginação inválido." }, { status: 400 });
    }
    const result = await listOrganizerEvents(scope, {
      before,
      archived: request.nextUrl.searchParams.get("arquivados") === "1",
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
    logApiError("Não foi possível listar os eventos do organizador");
    return NextResponse.json({ message: "Não foi possível listar os eventos." }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const body = CreateEvent.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json({ message: "Confira os dados do evento.", issues: body.error.issues }, { status: 400 });
    }
    const { design, gifts, ticketingMode, ...fields } = body.data;
    if (!ticketingMode && [fields.ticketDescription,fields.ticketDescriptionRich,fields.ticketCategory,fields.ticketAgeRating,fields.ticketEndsAt].some(value=>value!==undefined)) return NextResponse.json({message:"Campos exclusivos de eventos com ingressos."},{status:400});
    if (ticketingMode && TICKET_CREATION_PAUSED) return NextResponse.json({ code: "TICKETING_COMING_SOON", message: TICKET_CREATION_MESSAGE }, { status: 403 });
    if (ticketingMode && ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || request.headers.get("origin") !== request.nextUrl.origin || !await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }))) return NextResponse.json({ message: "Modalidade indisponível." }, { status: 403 });
    if (design && !(await featureEnabled("inviteEditor"))) {
      return NextResponse.json({ message: "A personalização de convites está indisponível." }, { status: 403 });
    }
    const event = await createOrganizerEvent(scope, ticketingMode ? { ...fields, ticketingMode: true, allowOpenList: false, allowCompanions: false, allowRsvpChanges: false, maxCompanionsPerGuest: null, companionPolicy: "none", companionNotice: "", rsvpDeadline: null } : fields, ticketingMode && design ? { ...design, giftsEnabled: false } : design, ticketingMode ? [] : gifts);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    if (error instanceof EventPlanLimitError) return NextResponse.json({ ...error.details, code: error.code, message: error.message }, { status: error.status });
    if (error instanceof MissingCompanionNoticeError || error instanceof InvalidEventScheduleError) {
      return NextResponse.json({
        message: error.message,
        issues: error instanceof InvalidEventScheduleError
          ? [{ path: [error.field], message: error.message }]
          : [{ path: ["companionNotice"], message: error.message }],
      }, { status: 400 });
    }
    logApiError("Não foi possível criar o evento do organizador");
    return NextResponse.json({ message: "Não foi possível criar o evento." }, { status: 500 });
  }
}

async function handleDELETE(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const parsed = BulkDelete.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Selecione eventos válidos para excluir." }, { status: 400 });

    const ids = [...new Set(parsed.data.ids)];
    const result = await withDbTransaction(async (session) => {
      const events = await EventDB.find({ _id: { $in: ids }, organizationId: scope.organizationId }).select("_id image ticketingMode published").session(session).lean();
      if (!events.length) return null;
      const ticketDrafts = events.filter(event => event.ticketingMode === true);
      const ticketIds = ticketDrafts.map(event => event._id);
      if (ticketDrafts.length) {
        if (ticketDrafts.some(event => event.published !== false)) throw new EventDeletionConflict("Eventos com ingressos publicados devem ser cancelados ou arquivados.");
        if (!await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }).session(session)) throw new EventDeletionConflict("Somente o proprietário pode excluir rascunhos de ingressos.");
        // Serialize against publication, ticket issuance and lot configuration.
        const locked = await EventDB.updateMany({ _id: { $in: ticketIds }, organizationId: scope.organizationId, ticketingMode: true, published: false }, { $inc: { guestQuotaGuard: 1 } }, { session });
        if (locked.matchedCount !== ticketIds.length || (await blockedTicketDraftIds(ticketIds, session)).size) throw new EventDeletionConflict("Este evento possui histórico de ingressos, pedidos ou publicação e não pode ser excluído.");
        await removeTicketDraftConfiguration(ticketIds, scope.organizationId, session);
      }
      const eventIds = events.map(event => event._id);
      await RSVPDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await ParticipationRequestDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await RSVPChangeNotificationDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await IndividualInvitationDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await InvitationRevisionDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await InvitationDraftDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await GiftItemDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      const deletion = await EventDB.deleteMany({ _id: { $in: eventIds }, organizationId: scope.organizationId, $or: [{ ticketingMode: { $ne: true } }, { ticketingMode: true, published: false }] }, { session });
      if (deletion.deletedCount !== eventIds.length) throw new Error("A modalidade de um evento mudou; exclusão cancelada.");
      for (const event of events) await recordAudit({
        actorId: scope.userId,
        role: "organizer",
        organizationId: scope.organizationId,
        resourceId: event._id,
        action: "event.delete",
      }, session);
      return { deletedCount: deletion.deletedCount, events };
    });
    if (!result) return NextResponse.json({ message: "Nenhum dos eventos selecionados foi encontrado." }, { status: 404 });
    const { events, deletedCount } = result;

    for (const event of events) {
      try { await deleteManagedCloudinaryImage(event.image, events.map(row => String(row._id))); }
      catch { logApiError("EVENT_IMAGE_CLEANUP_FAILED"); }
    }
    return NextResponse.json({ deletedCount });
  } catch (error) {
    if (error instanceof EventDeletionConflict) return NextResponse.json({ message: error.message }, { status: 409 });
    logApiError("Não foi possível excluir eventos do organizador");
    return NextResponse.json({ message: "Não foi possível excluir os eventos selecionados." }, { status: 502 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 1048576 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/eventos", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handleDELETE);
