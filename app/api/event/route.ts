import dbConnect from "@/lib/mongodb";
import { adminAuthorizationError } from "@/lib/admin-auth";
import { isGoogleMapsUrl } from "@/lib/google-maps";
import { dateStringInTimeZone } from "@/lib/timezone";
import EventDB from "@/models/EventDB";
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
  locationUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((value) => value === "" || isGoogleMapsUrl(value), {
      message: "Informe uma URL válida do Google Maps",
    })
    .optional()
    .default(""),
  companionPolicy: z.enum(["family", "anyone", "custom", "none"]).default("anyone"),
  companionNotice: z.string().trim().max(2000).optional().default(""),
  allowCompanions: z.boolean().default(false),
  maxCompanionsPerGuest: z.number().int().min(0).max(100).nullable().default(null),
  allowRsvpChanges: z.boolean().default(true),
  allowOpenList: z.boolean().default(true),
  published: z.boolean().default(true),
  rsvpDeadline: z.iso.datetime().nullable().optional(),
});

export async function GET() {
  try {
    await dbConnect();
    // A home pública exibe apenas eventos publicados e que ainda não
    // aconteceram (o dia do evento continua visível até o fim do dia em
    // America/Sao_Paulo).
    const events = await EventDB.find({
      published: { $ne: false },
      dateOfEvent: { $gte: dateStringInTimeZone() },
    })
      .select("image eventName dateOfEvent timeOfEvent addressOfEvent city state locationUrl")
      .lean();
    return NextResponse.json(
      events.map((event) => ({
        ...event,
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
  if (
    result.data.allowCompanions &&
    result.data.companionPolicy === "custom" &&
    !result.data.companionNotice
  ) {
    return NextResponse.json(
      { message: "Informe o aviso personalizado para acompanhantes" },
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