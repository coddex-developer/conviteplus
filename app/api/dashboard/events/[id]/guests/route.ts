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

type RouteContext = { params: Promise<{ id: string }> };

const ManualGuestSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: PhoneSchema,
}).strict();

async function handlePOST(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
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

  const result = ManualGuestSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Informe nome e telefone válido", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const event = await EventDB.findById(id).select("_id");
    if (!event) {
      return NextResponse.json({ message: "Evento não encontrado" }, { status: 404 });
    }

    const guest = await withDbTransaction(async (session) => {
      await requireGuestCapacity(event._id, session, 1);
      return new RSVPDB({ eventId: event._id, name: result.data.name, phone: result.data.phone,
        status: "pending", companionCount: 0 }).save({ session });
    });

    return NextResponse.json(
      {
        guest: {
          _id: String(guest._id),
          name: guest.name,
          phone: guest.phone,
          status: guest.status,
          companionCount: guest.companionCount,
        },
      },
      { status: 201 },
    );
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

    logApiError("/api/dashboard/events/[id]/guests");
    return NextResponse.json(
      { message: "Não foi possível adicionar o convidado" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/dashboard/events/[id]/guests", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
