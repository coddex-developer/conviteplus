import { confirmationDeadlinePassed, closedInvitationSummary } from "@/lib/invitation-visibility";
import dbConnect from "@/lib/mongodb";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { getAdminSession } from "@/lib/admin-auth";
import { deleteManagedCloudinaryImage } from "@/lib/cloudinary-assets";
import EventDB from "@/models/EventDB";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { parseEventUpdate } from "@/lib/event-schema";
import { isEventPublicationActive } from "@/lib/billing";

export async function GET(
    _req: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json({ message: "ID inválido" }, { status: 400 });
    }

    try {
        await dbConnect();
        const event = await EventDB.findOne({ _id: id, published: { $ne: false }, archivedAt: null, ticketingMode: { $ne: true } })
            .select("organizationId billingGrant image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowOpenList allowCompanions maxCompanionsPerGuest rsvpDeadline")
            .lean();
        if (!event || !(await isEventPublicationActive(event))) {
            return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
        }

        if (confirmationDeadlinePassed(event.rsvpDeadline)) return NextResponse.json(closedInvitationSummary(event), { headers: { "Cache-Control": "private, no-store" } });
        const identity = await getGuestSessionIdentity(_req);
        let participationStatus: "pending" | "approved" | "rejected" | null = null;
        if (identity) {
            const lookup = { eventId: id, accountId: identity.accountId };
            const [rsvp, request] = await Promise.all([
                RSVPDB.exists(lookup),
                ParticipationRequestDB.findOne(lookup)
                    .select("status")
                    .lean(),
            ]);
            participationStatus = rsvp ? "approved" : request?.status ?? null;
        }
        return NextResponse.json({
            _id: String(event._id),
            image: event.image,
            eventName: event.eventName,
            dateOfEvent: event.dateOfEvent,
            timeOfEvent: event.timeOfEvent,
            addressOfEvent: event.addressOfEvent,
            city: event.city,
            state: event.state,
            locationUrl: event.locationUrl ?? "",
            companionNotice: event.companionNotice ?? "",
            allowOpenList: event.allowOpenList !== false,
            allowCompanions: event.allowCompanions === true,
            maxCompanionsPerGuest: event.maxCompanionsPerGuest ?? null,
            rsvpDeadline: event.rsvpDeadline,
            deadlinePassed:
                !!event.rsvpDeadline &&
                event.rsvpDeadline.getTime() <= Date.now(),
            participationStatus,
        }, { headers: { "Cache-Control": "private, no-store" } });
    } catch (error) {
        console.error("Erro ao buscar evento:", error);
        return NextResponse.json(
            { message: "Erro interno no servidor" },
            { status: 500 },
        );
    }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminSession(req);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json({ message: "ID inválido" }, { status: 400 });
    }

    let body: unknown;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
    }

    const result = parseEventUpdate(body);

    if (!result.success) {
        return NextResponse.json(
            { message: "Dados inválidos", issues: result.error.issues },
            { status: 400 },
        );
    }
    if (
        result.data.allowCompanions !== false &&
        result.data.companionPolicy === "custom" &&
        !result.data.companionNotice?.trim()
    ) {
        return NextResponse.json(
            { message: "Informe o aviso personalizado para acompanhantes" },
            { status: 400 },
        );
    }

    try {
        const event = await withDbTransaction(async (session) => {
            const updated = await EventDB.findOneAndUpdate(
                { _id: id, ...(result.data.published === true ? { archivedAt: null } : {}) },
                result.data,
                { new: true, runValidators: true, session },
            );
            if (!updated) return null;
            await recordAudit({
                actorId: actor.id,
                role: "admin",
                organizationId: updated.organizationId,
                resourceId: updated._id,
                action: "event.update",
            }, session);
            return updated;
        });

        if (!event) {
            return NextResponse.json(
                { message: "Evento não encontrado" },
                { status: 404 },
            );
        }

        return NextResponse.json(event);
    } catch (error) {
        console.error("Erro ao atualizar evento:", error);
        return NextResponse.json(
            { message: "Erro interno no servidor" },
            { status: 500 },
        );
    }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const actor = await getAdminSession(_req);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return NextResponse.json({ message: "ID inválido" }, { status: 400 });
    }

    try {
        await dbConnect();
        const event = await EventDB.findById(id);
        if (!event) {
            return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
        }
        if (event.ticketingMode) return NextResponse.json({ message: "Eventos com ingressos exigem preservação do histórico financeiro. Não é permitido excluir definitivamente." }, { status: 409 });
        try {
            await deleteManagedCloudinaryImage(event.image);
        } catch (error) {
            console.error("Erro ao excluir imagem do Cloudinary:", error);
            return NextResponse.json(
                {
                    message:
                        error instanceof Error
                            ? error.message
                            : "Não foi possível excluir a imagem do Cloudinary.",
                },
                { status: 502 },
            );
        }

        const deletion = await withDbTransaction(async (session) => {
            const deleted = await EventDB.findOneAndDelete({ _id: id, ticketingMode: { $ne: true } }, { session });
            if (!deleted) return null;

            await RSVPDB.deleteMany({ eventId: id }, { session });
            await ParticipationRequestDB.deleteMany({ eventId: id }, { session });
            await RSVPChangeNotificationDB.deleteMany({ eventId: id }, { session });
            await recordAudit({
                actorId: actor.id,
                role: "admin",
                organizationId: deleted.organizationId,
                resourceId: deleted._id,
                action: "event.delete",
            }, session);
            return deleted._id;
        });
        if (!deletion) {
            return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
        }

        return NextResponse.json(
            {
                message: `Evento excluído com sucesso`,
                status: 200
            }
        );
    } catch (error) {
        console.error("Erro ao excluir evento:", error);
        return NextResponse.json(
            { message: "Erro interno no servidor" },
            { status: 500 },
        );
    }
}