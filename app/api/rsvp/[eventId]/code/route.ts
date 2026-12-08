import { withApiContract, logApiError } from "@/shared/http/contract";
import dbConnect from "@/lib/mongodb";
import { requestRsvpOtp } from "@/lib/guest-otp";
import { resolveInvitation, invitationMayUseEmail } from "@/lib/individual-invitations";
import EventDB from "@/models/EventDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";
import { isEventPublicationActive } from "@/lib/billing";

const RequestCodeSchema = z.object({
  email: z
    .string()
    .trim()
    .max(254)
    .refine((value) => z.email().safeParse(value).success, {
      message: "Informe um e-mail válido",
    }),
  invitationToken: z
    .string()
    .min(1, "Use o link de convite enviado pelo organizador").max(128),
}).strict();

type RouteContext = { params: Promise<{ eventId: string }> };

async function handlePOST(request: NextRequest, { params }: RouteContext) {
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

  const result = RequestCodeSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      {
        message:
          result.error.issues[0]?.message ?? "Confira os dados informados",
      },
      { status: 400 },
    );
  }

  try {
    const invitation = await resolveInvitation(eventId, result.data.invitationToken);
    if (!invitation) {
      return NextResponse.json(
        { message: "Use o link de convite enviado pelo organizador" },
        { status: 403 },
      );
    }
    await dbConnect();
    const event = await EventDB.findOne({ _id: eventId, archivedAt: null, published: true })
      .select("organizationId billingGrant published rsvpDeadline");
    if (!event || !(await isEventPublicationActive(event))) {
      return NextResponse.json(
        { message: "Evento não encontrado" },
        { status: 404 },
      );
    }
    if (event.rsvpDeadline && event.rsvpDeadline.getTime() <= Date.now()) {
      return NextResponse.json(
        { message: "O prazo de confirmação foi encerrado" },
        { status: 410 },
      );
    }

    if (!invitationMayUseEmail(invitation, result.data.email)) {
      return NextResponse.json({ message: "Use o e-mail do destinatário do convite." }, { status: 403 });
    }
    const outcome = await requestRsvpOtp(result.data.email, eventId, invitation.kind === "individual" ? invitation.tokenHash : undefined);
    if (!outcome.ok) {
      return NextResponse.json(
        {
          message: outcome.message,
          retryAfterSec: outcome.retryAfterSec,
          remainingResends: outcome.remainingResends,
        },
        { status: outcome.status },
      );
    }

    return NextResponse.json({
      message: "Código enviado para o seu e-mail",
      expiresInSec: outcome.expiresInSec,
      resendAvailableInSec: outcome.resendAvailableInSec,
      remainingResends: outcome.remainingResends,
    });
  } catch {
    logApiError("/api/rsvp/[eventId]/code");
    return NextResponse.json(
      { message: "Não foi possível enviar o código" },
      { status: 500 },
    );
  }
}

export const POST = withApiContract({
  method: "POST",
  route: "/api/rsvp/[eventId]/code",
  kind: "capability",
  body: { type: "json", maxBytes: 2048 },
  origin: "same-origin",
  rate: { limit: 20, seconds: 60 }
}, handlePOST);
