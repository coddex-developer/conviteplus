import dbConnect from "@/lib/mongodb";
import { adminAuthorizationError } from "@/lib/admin-auth";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

export const EventSchema = z.object({
  image: z.string().trim().min(1),
  eventName: z.string().trim().min(1),
  dateOfEvent: z.string().trim().min(1),
  timeOfEvent: z.string().trim().min(1),
  addressOfEvent: z.string().trim().min(1),
  city: z.string().trim().min(1),
  state: z.string().trim().min(1),
  allowCompanions: z.boolean().default(false),
  allowRsvpChanges: z.boolean().default(true),
  allowOpenList: z.boolean().default(true),
  rsvpDeadline: z.iso.datetime().nullable().optional(),
});

export async function GET() {
  try {
    await dbConnect();
    const events = await EventDB.find().lean();
    const rsvpCounts = await RSVPDB.aggregate<{
      _id: unknown;
      confirmedPeople: number;
    }>([
      { $match: { status: "confirmed" } },
      {
        $group: {
          _id: "$eventId",
          confirmedPeople: { $sum: { $add: [1, "$companionCount"] } },
        },
      },
    ]);
    const confirmedPeopleByEvent = new Map(
      rsvpCounts.map((item) => [String(item._id), item.confirmedPeople]),
    );

    return NextResponse.json(
      events.map(({ guests, ...event }) => ({
        ...event,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
        confirmedPeople:
          (guests?.length ?? 0) +
          (confirmedPeopleByEvent.get(String(event._id)) ?? 0),
      })),
    );
  } catch (error) {
    console.error("Erro ao buscar eventos:", error);
    return NextResponse.json(
      { message: "Erro interno no servidor" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const authorizationError = adminAuthorizationError(req);
  if (authorizationError) return authorizationError;

  let body: unknown;

  try {
    body = await req.json();
  } catch (error) {
    console.error("Corpo JSON inválido:", error);
    return NextResponse.json(
      { message: "Corpo JSON inválido" },
      { status: 400 },
    );
  }

  const result = EventSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Dados inválidos", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    await dbConnect();
    const event = await EventDB.create(result.data);
    return NextResponse.json(event, { status: 201 });
  } catch (error) {
    console.error("Erro ao salvar evento:", error);
    return NextResponse.json(
      { message: "Erro interno no servidor" },
      { status: 500 },
    );
  }
}