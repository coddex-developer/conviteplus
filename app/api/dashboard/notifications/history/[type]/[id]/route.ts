import { withApiContract, logApiError } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import RSVPChangeNotificationDB from "@/models/RSVPChangeNotificationDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = { params: Promise<{ type: string; id: string }> };

async function handleGET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;
  const { type, id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "Notificação inválida" }, { status: 400 });
  }

  try {
    await dbConnect();
    // O painel administrativo só recebe avisos de eventos legados sem organização.
    const legacyEventIds = await EventDB.distinct("_id", { organizationId: null });
    const adminEventScope = { eventId: { $in: legacyEventIds } };
    const item =
      type === "request"
        ? await ParticipationRequestDB.findOne({ _id: id, ...adminEventScope }).lean()
        : type === "change"
          ? await RSVPChangeNotificationDB.findOne({ _id: id, ...adminEventScope }).lean()
          : null;
    if (!item) {
      return NextResponse.json(
        { message: "Notificação não encontrada" },
        { status: type === "request" || type === "change" ? 404 : 400 },
      );
    }

    const event = await EventDB.findById(item.eventId)
      .select("eventName dateOfEvent")
      .lean();
    if (!event) {
      return NextResponse.json(
        { message: "O evento desta notificação não está mais disponível" },
        { status: 404 },
      );
    }
    return NextResponse.json({
      notification: {
        ...item,
        _id: String(item._id),
        type,
        readAt:
          type === "request"
            ? item.adminReadAt ?? null
            : item.readAt ?? null,
        event: {
          _id: String(event._id),
          eventName: event.eventName,
          dateOfEvent: event.dateOfEvent,
        },
      },
    });
  } catch  {
    logApiError("/api/dashboard/notifications/history/[type]/[id]");
    return NextResponse.json(
      { message: "Não foi possível carregar a notificação" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/notifications/history/[type]/[id]", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);
