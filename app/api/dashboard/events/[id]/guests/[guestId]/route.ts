import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import { withDbTransaction } from "@/lib/db-transaction";
import { EventPlanLimitError, requireGuestCapacity } from "@/lib/billing";
import { PhoneSchema } from "@/lib/phone";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

type RouteContext = {
  params: Promise<{ id: string; guestId: string }>;
};

const GuestUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: PhoneSchema,
  status: z.enum(["pending", "confirmed", "maybe", "declined"]),
  companionCount: z.number().int().min(0).refine(Number.isSafeInteger),
}).strict();

const LegacyGuestUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100),
}).strict();

async function handlePATCH(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id, guestId } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const legacyMatch = /^legacy-(\d+)$/.exec(guestId);
  if (legacyMatch) {
    const result = LegacyGuestUpdateSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { message: "Informe um nome válido", issues: result.error.issues },
        { status: 400 },
      );
    }

    try {
      await dbConnect();
      const event = await EventDB.findById(id);
      const index = Number(legacyMatch[1]);
      if (!event || !Number.isSafeInteger(index) || index >= event.guests.length) {
        return NextResponse.json({ message: "Convidado não encontrado" }, { status: 404 });
      }

      event.guests[index] = result.data.name;
      await event.save();
      return NextResponse.json({ guest: { _id: guestId, name: result.data.name } });
    } catch  {
      logApiError("/api/dashboard/events/[id]/guests/[guestId]");
      return NextResponse.json(
        { message: "Não foi possível atualizar o convidado" },
        { status: 500 },
      );
    }
  }

  if (!mongoose.Types.ObjectId.isValid(guestId)) {
    return NextResponse.json({ message: "ID do convidado inválido" }, { status: 400 });
  }

  const result = GuestUpdateSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados do convidado", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(id).select(
      "allowCompanions maxCompanionsPerGuest",
    );
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }
    if (
      event.allowCompanions &&
      result.data.status === "confirmed" &&
      event.maxCompanionsPerGuest != null &&
      result.data.companionCount > event.maxCompanionsPerGuest
    ) {
      return NextResponse.json(
        {
          message: `O limite deste evento é de ${event.maxCompanionsPerGuest + 1} pessoa(s), incluindo o convidado principal, adultos e crianças.`,
        },
        { status: 400 },
      );
    }

    const { name, phone, status } = result.data;
    const companionCount = event.allowCompanions && status === "confirmed" ? result.data.companionCount : 0;
    const guest = await withDbTransaction(async (session) => {
      await requireGuestCapacity(id, session, status === "declined" ? 0 : 1 + companionCount, new mongoose.Types.ObjectId(guestId));
      const previous = await RSVPDB.findOne({ _id: guestId, eventId: id }).select("childCompanionCount").session(session).lean();
      return RSVPDB.findOneAndUpdate({ _id: guestId, eventId: id }, { name, phone, status, companionCount, childCompanionCount: Math.min(previous?.childCompanionCount ?? 0, companionCount) },
        { new: true, runValidators: true, session }).select("_id name phone status companionCount");
    });

    if (!guest) {
      return NextResponse.json({ message: "Convidado não encontrado" }, { status: 404 });
    }
    return NextResponse.json({
      guest: {
        _id: String(guest._id),
        name: guest.name,
        phone: guest.phone,
        status: guest.status,
        companionCount: guest.companionCount,
      },
    });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Já existe um convidado com esse telefone neste evento" },
        { status: 409 },
      );
    }

    logApiError("/api/dashboard/events/[id]/guests/[guestId]");
    return NextResponse.json(
      { message: "Não foi possível atualizar o convidado" },
      { status: 500 },
    );
  }
}

async function handleDELETE(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id, guestId } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }

  const legacyMatch = /^legacy-(\d+)$/.exec(guestId);
  try {
    await dbConnect();
    if (legacyMatch) {
      const event = await EventDB.findById(id);
      const index = Number(legacyMatch[1]);
      if (!event || !Number.isSafeInteger(index) || index >= event.guests.length) {
        return NextResponse.json({ message: "Convidado não encontrado" }, { status: 404 });
      }

      event.guests.splice(index, 1);
      await event.save();
      return NextResponse.json({ message: "Convidado removido" });
    }

    if (!mongoose.Types.ObjectId.isValid(guestId)) {
      return NextResponse.json({ message: "ID do convidado inválido" }, { status: 400 });
    }

    const guest = await RSVPDB.findOneAndDelete({ _id: guestId, eventId: id });
    if (!guest) {
      return NextResponse.json({ message: "Convidado não encontrado" }, { status: 404 });
    }
    return NextResponse.json({ message: "Convidado removido" });
  } catch  {
    logApiError("/api/dashboard/events/[id]/guests/[guestId]");
    return NextResponse.json(
      { message: "Não foi possível remover o convidado" },
      { status: 500 },
    );
  }
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/dashboard/events/[id]/guests/[guestId]", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/dashboard/events/[id]/guests/[guestId]", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handleDELETE);
