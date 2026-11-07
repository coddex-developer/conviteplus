import {
  getGuestSessionPhone,
  guestAuthorizationError,
} from "@/lib/guest-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = guestAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const phone = getGuestSessionPhone(request);
  if (!phone) {
    return NextResponse.json({ message: "Sessão expirada" }, { status: 401 });
  }

  try {
    await dbConnect();
    const notifications = await ParticipationRequestDB.find({ phone })
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean();
    const eventIds = [
      ...new Set(notifications.map((notification) => String(notification.eventId))),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json({
      notifications: notifications.flatMap((notification) => {
        const event = eventById.get(String(notification.eventId));
        if (!event) return [];
        return [
          {
            _id: String(notification._id),
            status: notification.status,
            updatedAt: notification.updatedAt,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              dateOfEvent: event.dateOfEvent,
            },
          },
        ];
      }),
    });
  } catch (error) {
    console.error("Erro ao carregar notificações do convidado:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar suas notificações" },
      { status: 500 },
    );
  }
}
