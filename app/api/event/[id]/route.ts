import dbConnect from "@/lib/mongodb";
import { adminAuthorizationError } from "@/lib/admin-auth";
import { deleteManagedCloudinaryImage } from "@/lib/cloudinary-assets";
import EventDB from "@/models/EventDB";
import { getGuestSessionIdentity } from "@/lib/guest-auth";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { EventSchema } from "../route";

const EventSchemaUpdate = EventSchema;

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
        const event = await EventDB.findOne({ _id: id, published: { $ne: false } })
            .select("image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl companionPolicy companionNotice allowOpenList allowCompanions maxCompanionsPerGuest rsvpDeadline")
            .lean();
        if (!event) {
            return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
        }

        const identity = getGuestSessionIdentity(_req);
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
    const authorizationError = adminAuthorizationError(req);
    if (authorizationError) return authorizationError;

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

    const EventPatchSchema = EventSchemaUpdate.partial()
        .strict()
        .refine((data) => Object.keys(data).length > 0, {
            message: "Informe ao menos um campo para atualizar",
        });
    const result = EventPatchSchema.safeParse(body);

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
        await dbConnect();
        const event = await EventDB.findByIdAndUpdate(id, result.data, {
            new: true,
            runValidators: true,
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
    const authorizationError = adminAuthorizationError(_req);
    if (authorizationError) return authorizationError;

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

        await event.deleteOne();
        await Promise.all([
            RSVPDB.deleteMany({ eventId: id }),
            ParticipationRequestDB.deleteMany({ eventId: id }),
            RSVPChangeNotificationDB.deleteMany({ eventId: id }),
        ]);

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