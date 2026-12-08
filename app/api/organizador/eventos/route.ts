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
import GiftItemDB from "@/models/GiftItemDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { giftInput } from "@/lib/gift-list";

const BulkDelete = z.object({ ids: z.array(z.string().regex(/^[a-f0-9]{24}$/i)).min(1).max(100) }).strict();

const CreateEvent = EventSchema.omit({ published: true }).extend({
  image: EventSchema.shape.image.refine(validOrganizerImage, { message: "Informe um link HTTPS de imagem." }),
  design: invitationDesignSchema.optional(),
  ticketingMode: z.literal(true).optional(),
  localCoverPending: z.boolean().optional(),
  gifts: z.array(giftInput).max(100).optional().default([]),
}).strict();

export async function GET(request: NextRequest) {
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
    if (error instanceof BillingError) {
      return NextResponse.json({
        code: error.code,
        message: error.message,
        ...error.details,
      }, { status: error.status });
    }
    console.error("Não foi possível listar os eventos do organizador", error);
    return NextResponse.json({ message: "Não foi possível listar os eventos." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const body = CreateEvent.safeParse(await request.json().catch(() => null));
    if (!body.success) {
      return NextResponse.json({ message: "Confira os dados do evento.", issues: body.error.issues }, { status: 400 });
    }
    const { design, gifts, ticketingMode, ...fields } = body.data;
    if (!ticketingMode && [fields.ticketDescription,fields.ticketDescriptionRich,fields.ticketCategory,fields.ticketAgeRating,fields.ticketEndsAt].some(value=>value!==undefined)) return NextResponse.json({message:"Campos exclusivos de eventos com ingressos."},{status:400});
    if (ticketingMode && ((await ticketValue("TICKETING_EXPERIMENTAL")) !== "true" || request.headers.get("origin") !== request.nextUrl.origin || !await OrganizationMemberDB.exists({ organizationId: scope.organizationId, userId: scope.userId, active: true, role: "owner" }))) return NextResponse.json({ message: "Modalidade indisponível." }, { status: 403 });
    if (design && !(await featureEnabled("inviteEditor"))) {
      return NextResponse.json({ message: "A personalização de convites está indisponível." }, { status: 403 });
    }
    const event = await createOrganizerEvent(scope, ticketingMode ? { ...fields, ticketingMode: true, allowOpenList: false, allowCompanions: false, allowRsvpChanges: false, maxCompanionsPerGuest: null, companionPolicy: "none", companionNotice: "", rsvpDeadline: null } : fields, ticketingMode && design ? { ...design, giftsEnabled: false } : design, ticketingMode ? [] : gifts);
    return NextResponse.json({ event }, { status: 201 });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (error instanceof MissingCompanionNoticeError || error instanceof InvalidEventScheduleError) {
      return NextResponse.json({
        message: error.message,
        issues: error instanceof InvalidEventScheduleError
          ? [{ path: [error.field], message: error.message }]
          : undefined,
      }, { status: 400 });
    }
    console.error("Não foi possível criar o evento do organizador", error);
    return NextResponse.json({ message: "Não foi possível criar o evento." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const parsed = BulkDelete.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Selecione eventos válidos para excluir." }, { status: 400 });

    const ids = [...new Set(parsed.data.ids)];
    const events = await EventDB.find({ _id: { $in: ids }, organizationId: scope.organizationId }).select("_id image ticketingMode").lean();
    if (events.some(event => event.ticketingMode === true)) return NextResponse.json({ message: "Eventos com ingressos devem ser arquivados para preservar o histórico." }, { status: 409 });
    if (!events.length) return NextResponse.json({ message: "Nenhum dos eventos selecionados foi encontrado." }, { status: 404 });

    for (const event of events) {
      await deleteManagedCloudinaryImage(event.image);
    }

    const deletedCount = await withDbTransaction(async (session) => {
      const eventIds = events.map((event) => event._id);
      await RSVPDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await ParticipationRequestDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await RSVPChangeNotificationDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await IndividualInvitationDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await InvitationRevisionDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      await GiftItemDB.deleteMany({ eventId: { $in: eventIds } }, { session });
      const deletion = await EventDB.deleteMany({ _id: { $in: eventIds }, organizationId: scope.organizationId, ticketingMode: { $ne: true } }, { session });
      if (deletion.deletedCount !== eventIds.length) throw new Error("A modalidade de um evento mudou; exclusão cancelada.");
      await Promise.all(events.map((event) => recordAudit({
        actorId: scope.userId,
        role: "organizer",
        organizationId: scope.organizationId,
        resourceId: event._id,
        action: "event.delete",
      }, session)));
      return deletion.deletedCount;
    });

    return NextResponse.json({ deletedCount });
  } catch (error) {
    console.error("Não foi possível excluir eventos do organizador", error);
    return NextResponse.json({ message: "Não foi possível excluir os eventos selecionados." }, { status: 502 });
  }
}
