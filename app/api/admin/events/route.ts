import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    const events = await EventDB.find().sort({ createdAt: -1 }).lean();
    const responses = await RSVPDB.find({
      eventId: { $in: events.map((event) => event._id) },
    })
      .sort({ createdAt: -1 })
      .lean();
    const responsesByEvent = new Map<string, typeof responses>();

    for (const response of responses) {
      const eventId = String(response.eventId);
      const eventResponses = responsesByEvent.get(eventId) ?? [];
      eventResponses.push(response);
      responsesByEvent.set(eventId, eventResponses);
    }

    return NextResponse.json(
      events.map(({ guests, ...event }) => {
        const eventResponses = responsesByEvent.get(String(event._id)) ?? [];
        return {
          ...event,
          confirmedPeople:
            (guests?.length ?? 0) +
            eventResponses
              .filter((response) => response.status === "confirmed")
              .reduce(
                (total, response) => total + 1 + response.companionCount,
                0,
              ),
          responses: eventResponses,
        };
      }),
    );
  } catch (error) {
    console.error("Erro ao carregar eventos do administrador:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os eventos" },
      { status: 500 },
    );
  }
}
