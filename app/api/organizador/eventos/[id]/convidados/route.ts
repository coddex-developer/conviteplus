import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { EventPlanLimitError } from "@/lib/billing";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { AssistedGuestError, removeOrganizerGuest, saveOrganizerGuest, setOrganizerGuestArrival } from "@/lib/organizer-attendance";
import { PhoneSchema } from "@/lib/phone";

const Guest = z.object({
  name: z.string().trim().min(2).max(100),
  phone: PhoneSchema.nullable(),
  status: z.enum(["pending", "confirmed", "maybe", "declined"]),
  companionCount: z.number().int().min(0).max(10000).optional(),
  childCompanionCount: z.number().int().min(0).max(10000).optional(),
  assistedChannel: z.enum(["phone", "whatsapp", "person", "other"]).nullable().optional(),
  assistedNote: z.string().trim().max(300).optional(),
  answers: z.record(z.string().max(80), z.string().trim().max(500)).refine(value => Object.keys(value).length <= 5).optional(),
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
    if (error instanceof AssistedGuestError) return NextResponse.json({ message: error.message }, { status: 400 });
    if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Já existe um convidado com esse telefone no evento." }, { status: 409 });
    }
    return NextResponse.json({ message: "Não foi possível salvar o convidado." }, { status: 500 });
  }
}

async function handlePOST(request: NextRequest, context: Context) {
  return save(request, context, false);
}

async function handlePATCH(request: NextRequest, context: Context) {
  const data = await request.clone().json().catch(() => null);
  if (data && typeof data === "object" && "arrived" in data) {
    try {
      const scope = await getOrganizerScope(request);
      if (!scope) return organizerAuthorizationError();
      const { id } = await context.params;
      const guestId = request.nextUrl.searchParams.get("convidado");
      const arrival = z.object({ arrived: z.boolean() }).strict().safeParse(data);
      if (!arrival.success || !guestId || !mongoose.isObjectIdOrHexString(id) || !mongoose.isObjectIdOrHexString(guestId)) return NextResponse.json({ message: "Confira o convidado." }, { status: 400 });
      const result = await setOrganizerGuestArrival(scope, id, guestId, arrival.data.arrived);
      return result ? NextResponse.json(result) : NextResponse.json({ message: "Convidado não encontrado ou sem presença confirmada." }, { status: 409 });
    } catch (error) {
      if (error instanceof EventPlanLimitError) return NextResponse.json({ message: error.message }, { status: 409 });
      return NextResponse.json({ message: "Não foi possível registrar a chegada." }, { status: 500 });
    }
  }
  return save(request, context, true);
}

async function handleDELETE(request: NextRequest, { params }: Context) {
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

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/eventos/[id]/convidados", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/eventos/[id]/convidados", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 4096 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);

export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/eventos/[id]/convidados", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "none" }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handleDELETE);
