import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    const requestedPage = Number(request.nextUrl.searchParams.get("page"));
    const page =
      Number.isSafeInteger(requestedPage) && requestedPage > 0
        ? requestedPage
        : 1;
    const pageSize = 10;
    const [total, pending, applications] = await Promise.all([
      ParticipationRequestDB.countDocuments(),
      ParticipationRequestDB.countDocuments({ status: "pending" }),
      ParticipationRequestDB.aggregate([
        {
          $addFields: {
            statusOrder: { $cond: [{ $eq: ["$status", "pending"] }, 0, 1] },
          },
        },
        { $sort: { statusOrder: 1, createdAt: -1 } },
        { $skip: (page - 1) * pageSize },
        { $limit: pageSize },
      ]),
    ]);
    const eventIds = [...new Set(applications.map((application) => String(application.eventId)))];
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent")
      .lean();
    const eventById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json({
      notifications: applications.flatMap((application) => {
        const event = eventById.get(String(application.eventId));
        if (!event) return [];
        return [
          {
            _id: String(application._id),
            guestName: application.guestName,
            phone: application.phone,
            status: application.status,
            createdAt: application.createdAt,
            event: {
              _id: String(event._id),
              eventName: event.eventName,
              dateOfEvent: event.dateOfEvent,
            },
          },
        ];
      }),
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
      pending,
    });
  } catch (error) {
    console.error("Erro ao carregar notificações do dashboard:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar as notificações" },
      { status: 500 },
    );
  }
}
