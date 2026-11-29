import mongoose from "mongoose";
import { EventPlanLimitError } from "@/lib/billing";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { removeOrganizerGuest, saveOrganizerGuest } from "@/lib/organizer-attendance";
import { PhoneSchema } from "@/lib/phone";

const Guest = z.object({
  name: z.string().trim().min(2).max(100),
  phone: PhoneSchema.nullable(),
  status: z.enum(["pending", "confirmed", "maybe", "declined"]),
}).strict();

type Context = { params: Promise<{ id: string }> };

async function save(request: NextRequest, { params }: Context, editing: boolean) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    const guestId = editing ? request.nextUrl.searchParams.get("convidado") : null;
    if (!mongoose.isObjectIdOrHexString(id) || (editing && !mongoose.isObjectIdOrHexString(guestId))) {
      return NextResponse.json({ message: "Evento ou convidado não encontrado." }, { status: 404 });
    }
    const guest = Guest.safeParse(await request.json().catch(() => null));
    if (!guest.success) return NextResponse.json({ message: "Confira o nome, telefone e situação do convidado." }, { status: 400 });

    const result = await saveOrganizerGuest(scope, id, guest.data, guestId ?? undefined);
    return result
      ? NextResponse.json(result, { status: editing ? 200 : 201 })
      : NextResponse.json({ message: "Evento ativo ou convidado não encontrado." }, { status: 404 });
  } catch (error) {
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Já existe um convidado com esse telefone no evento." }, { status: 409 });
    }
    return NextResponse.json({ message: "Não foi possível salvar o convidado." }, { status: 500 });
  }
}

export async function POST(request: NextRequest, context: Context) {
  return save(request, context, false);
}

export async function PATCH(request: NextRequest, context: Context) {
  return save(request, context, true);
}

export async function DELETE(request: NextRequest, { params }: Context) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    const { id } = await params;
    const guestId = request.nextUrl.searchParams.get("convidado");
    const removed = guestId && mongoose.isObjectIdOrHexString(id) &&
      mongoose.isObjectIdOrHexString(guestId) && await removeOrganizerGuest(scope, id, guestId);
    return removed
      ? NextResponse.json({ removed: true })
      : NextResponse.json({ message: "Evento ativo ou convidado não encontrado." }, { status: 404 });
  } catch {
    return NextResponse.json({ message: "Não foi possível remover o convidado." }, { status: 500 });
  }
}
