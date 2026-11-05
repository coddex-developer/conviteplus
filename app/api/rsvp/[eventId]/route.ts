import dbConnect from "@/lib/mongodb";
import { normalizePhone, PhoneSchema } from "@/lib/phone";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const RSVPStatusSchema = z.enum(["confirmed", "maybe", "declined"]);
const CompanionCountSchema = z
  .number()
  .int()
  .min(0)
  .refine(Number.isSafeInteger, {
    error: "Informe uma quantidade válida de acompanhantes",
  });
const CreateRSVPSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: PhoneSchema,
  status: RSVPStatusSchema,
  companionCount: CompanionCountSchema.default(0),
});
const UpdateRSVPSchema = z.object({
  phone: PhoneSchema,
  status: RSVPStatusSchema,
  companionCount: CompanionCountSchema.optional(),
});

type RouteContext = { params: Promise<{ eventId: string }> };

async function findOpenEvent(eventId: string) {
  await dbConnect();
  const event = await EventDB.findById(eventId);
  if (!event) {
    return { error: NextResponse.json({ message: "Evento não encontrado" }, { status: 404 }) };
  }
  if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
    return { error: NextResponse.json({ message: "O prazo de confirmação foi encerrado" }, { status: 410 }) };
  }
  return { event };
}

export async function POST(request: NextRequest, { params }: RouteContext) {
  const { eventId } = await params;
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = CreateRSVPSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira nome, telefone e resposta", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    const { event, error } = await findOpenEvent(eventId);
    if (error) return error;
    const companionCount =
      event.allowCompanions && result.data.status === "confirmed"
      ? result.data.companionCount
      : 0;
    const response = await RSVPDB.create({
      eventId: event._id,
      name: result.data.name,
      phone: result.data.phone,
      status: result.data.status,
      companionCount,
    });
    return NextResponse.json(
      { message: "Resposta registrada", responseId: String(response._id) },
      { status: 201 },
    );
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      return NextResponse.json(
        { message: "Este telefone já respondeu ao evento. Use a página de presença para alterar a resposta." },
        { status: 409 },
      );
    }
    console.error("Erro ao salvar confirmação:", error);
    return NextResponse.json(
      { message: "Não foi possível registrar sua resposta" },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const { eventId } = await params;
  if (!mongoose.Types.ObjectId.isValid(eventId)) {
    return NextResponse.json({ message: "Evento inválido" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = UpdateRSVPSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira telefone e resposta", issues: result.error.issues },
      { status: 400 },
    );
  }

  try {
    const { event, error } = await findOpenEvent(eventId);
    if (error) return error;

    const update: { status: string; companionCount?: number } = {
      status: result.data.status,
    };
    if (!event.allowCompanions) {
      update.companionCount = 0;
    } else if (
      result.data.status === "confirmed" &&
      result.data.companionCount !== undefined
    ) {
      update.companionCount = result.data.companionCount;
    }

    const response = await RSVPDB.findOneAndUpdate(
      {
        eventId: event._id,
        phone: normalizePhone(result.data.phone),
      },
      update,
      { new: true, runValidators: true },
    );
    if (!response) {
      return NextResponse.json(
        { message: "Não encontramos uma resposta com este telefone para o evento" },
        { status: 404 },
      );
    }
    return NextResponse.json({ message: "Resposta atualizada" });
  } catch (error) {
    console.error("Erro ao atualizar confirmação:", error);
    return NextResponse.json(
      { message: "Não foi possível atualizar sua resposta" },
      { status: 500 },
    );
  }
}
