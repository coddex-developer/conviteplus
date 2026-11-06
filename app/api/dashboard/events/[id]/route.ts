import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = { params: Promise<{ id: string }> };
type GuestStatus = "pending" | "confirmed" | "maybe" | "declined";

const EventSettingsSchema = z
  .object({
    allowRsvpChanges: z.boolean().optional(),
    allowOpenList: z.boolean().optional(),
  })
  .strict()
  .refine((settings) => Object.keys(settings).length > 0, {
    error: "Selecione ao menos uma configuração para atualizar",
  });

export async function GET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(id).lean();
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    const guests = await RSVPDB.find({ eventId: event._id })
      .sort({ status: 1, name: 1 })
      .lean();
    const guestList = guests.map((guest) => ({
      _id: String(guest._id),
      name: guest.name,
      phone: guest.phone,
      status: guest.status as GuestStatus,
      companionCount: guest.companionCount,
      createdAt: guest.createdAt,
      updatedAt: guest.updatedAt,
    }));
    const legacyGuestList = (event.guests ?? []).map(
      (name: string, index: number) => ({
      _id: `legacy-${index}`,
      name,
      phone: "",
      status: "confirmed",
      companionCount: 0,
      legacy: true,
      }),
    );
    const counts = guestList.reduce(
      (total, guest) => {
        total[guest.status] += 1;
        if (guest.status === "confirmed") {
          total.confirmedPeople += 1 + guest.companionCount;
        }
        return total;
      },
      {
        pending: 0,
        confirmed: 0,
        maybe: 0,
        declined: 0,
        confirmedPeople: 0,
      },
    );
    const { guests: legacyGuests, ...eventData } = event;

    return NextResponse.json({
      event: {
        ...eventData,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
      },
      stats: {
        ...counts,
        confirmed: counts.confirmed + (legacyGuests?.length ?? 0),
        confirmedPeople:
          counts.confirmedPeople + (legacyGuests?.length ?? 0),
        total: guestList.length + (legacyGuests?.length ?? 0),
        legacyConfirmed: legacyGuests?.length ?? 0,
      },
      guests: [...legacyGuestList, ...guestList],
    });
  } catch (error) {
    console.error("Erro ao carregar detalhes do evento:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os detalhes do evento" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = EventSettingsSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Configurações inválidas", issues: result.error.issues },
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
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    return NextResponse.json({
      allowRsvpChanges: event.allowRsvpChanges,
      allowOpenList: event.allowOpenList,
    });
  } catch (error) {
    console.error("Erro ao atualizar configurações do evento:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar as configurações" },
      { status: 500 },
    );
  }
}
