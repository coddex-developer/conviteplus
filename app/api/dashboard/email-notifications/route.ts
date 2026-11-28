import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";

const PAGE_SIZE = 20;

export async function GET(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const parsedPage = Number(request.nextUrl.searchParams.get("page") ?? 1);
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0
      ? Math.min(parsedPage, 1000)
      : 1;

  try {
    await dbConnect();
    const [total, notifications] = await Promise.all([
      EmailNotificationDB.countDocuments(),
      EmailNotificationDB.find()
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean(),
    ]);

    const eventIds = [
      ...new Set(notifications.map((item) => String(item.eventId))),
    ];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json({
      notifications: notifications.map((item) => ({
        _id: String(item._id),
        guestName: item.guestName,
        guestPhone: item.guestPhone,
        email: item.email,
        type: item.type,
        status: item.status,
        error: item.error,
        accepted: item.accepted,
        attemptCount: item.attemptCount,
        attemptedAt: item.attemptedAt ?? null,
        createdAt: item.createdAt,
        event: eventById.get(String(item.eventId))
          ? {
              _id: String(item.eventId),
              eventName:
                eventById.get(String(item.eventId))?.eventName ??
                "Evento removido",
              dateOfEvent:
                eventById.get(String(item.eventId))?.dateOfEvent ?? "",
            }
          : null,
      })),
      pagination: {
        page,
        pageSize: PAGE_SIZE,
        total,
        totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      },
    });
  } catch (error) {
    console.error("Erro ao carregar histórico de e-mails:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar o histórico de e-mails" },
      { status: 500 },
    );
  }
}
