import dbConnect from "@/lib/mongodb";
import { PhoneSchema } from "@/lib/phone";
import RSVPDB from "@/models/RSVPDB";
import EventDB from "@/models/EventDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const LookupSchema = z.object({ phone: PhoneSchema });

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = LookupSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json({ message: "Informe um telefone válido" }, { status: 400 });
  }

  try {
    await dbConnect();
    const responses = await RSVPDB.find({ phone: result.data.phone })
      .sort({ createdAt: -1 })
      .lean();
    const eventIds = responses.map((response) => response.eventId);
    const events = await EventDB.find({ _id: { $in: eventIds } })
      .select("eventName dateOfEvent timeOfEvent city state allowCompanions allowRsvpChanges allowOpenList rsvpDeadline")
      .lean();
    const eventsById = new Map(events.map((event) => [String(event._id), event]));

    return NextResponse.json(
      responses.flatMap((response) => {
        const event = eventsById.get(String(response.eventId));
        if (!event) return [];
        return [
          {
            _id: String(response._id),
            eventId: String(response.eventId),
            name: response.name,
            status: response.status,
            companionCount: response.companionCount,
            event,
          },
        ];
      }),
    );
  } catch (error) {
    console.error("Erro ao buscar confirmações por telefone:", error);
    return NextResponse.json(
      { message: "Não foi possível localizar suas confirmações" },
      { status: 500 },
    );
  }
}
