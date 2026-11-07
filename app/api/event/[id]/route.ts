import dbConnect from "@/lib/mongodb";
import { adminAuthorizationError } from "@/lib/admin-auth";
import EventDB from "@/models/EventDB";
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
        const event = await EventDB.findById(id).lean();
        if (!event) {
            return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
        }

        const confirmedResponses = await RSVPDB.aggregate<{ people: number }>([
            {
                $match: {
                    eventId: new mongoose.Types.ObjectId(id),
                    status: "confirmed",
                },
            },
            {
                $group: {
                    _id: null,
                    people: { $sum: { $add: [1, "$companionCount"] } },
                },
            },
        ]);
        const { guests, ...publicEvent } = event;
        return NextResponse.json({
            ...publicEvent,
            allowRsvpChanges: publicEvent.allowRsvpChanges !== false,
            allowOpenList: publicEvent.allowOpenList !== false,
            deadlinePassed:
                !!publicEvent.rsvpDeadline &&
                publicEvent.rsvpDeadline.getTime() <= Date.now(),
            confirmedPeople:
                (guests?.length ?? 0) + (confirmedResponses[0]?.people ?? 0),
        });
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
        const event = await EventDB.findByIdAndDelete(id);
        await RSVPDB.deleteMany({ eventId: id });

        if (!event) {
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