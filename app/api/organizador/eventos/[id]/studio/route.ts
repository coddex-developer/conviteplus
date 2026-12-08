import { authorizeOrganizerEventRoute } from "@/features/accounts/server/organizer-event-authorization";
import { ImageOwnershipError } from "@/lib/managed-event-images";
import { withApiContract, logApiError } from "@/shared/http/contract";
import mongoose from "mongoose";
import { BillingError } from "@/lib/billing";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { featureEnabled } from "@/lib/feature-flags";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import {
  InvalidEventScheduleError,
  MissingCompanionNoticeError,
  StudioEventConflictError,
  StudioGiftConflictError,
  updateOrganizerStudioEvent,
} from "@/lib/organizer-events";
import { EventSchema, validOrganizerImage } from "@/lib/event-schema";
import { studioGiftInput } from "@/lib/gift-list";
import { invitationDesignSchema } from "@/lib/invitation-design";

const StudioSave = EventSchema.omit({ published: true }).extend({
  image: EventSchema.shape.image.refine(validOrganizerImage, {
    message: "Informe um link HTTPS de imagem.",
  }),
  localCoverPending: z.boolean().optional(),
  invitationVersion: z.number().int().nonnegative(),
  design: invitationDesignSchema,
  publishDesign: z.boolean().default(false),
  gifts: z.array(studioGiftInput).max(100).default([]),
}).strict();

async function handlePATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    if (!(await featureEnabled("inviteEditor"))) {
      return NextResponse.json(
        { message: "A personalização de convites está indisponível." },
        { status: 403 },
      );
    }

    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) {
      return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
    }
    const parsed = StudioSave.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Confira os dados do convite.", issues: parsed.error.issues },
        { status: 400 },
      );
    }

    const {
      invitationVersion,
      design,
      publishDesign,
      gifts,
      ...fields
    } = parsed.data;
    const result = await updateOrganizerStudioEvent(
      scope,
      id,
      fields,
      design,
      gifts,
      invitationVersion,
      publishDesign,
    );
    return result
      ? NextResponse.json(result)
      : NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
  } catch (error) {
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    if (error instanceof BillingError) return NextResponse.json({ message: error.message, code: error.code }, { status: error.status });
    if (error instanceof InvalidEventScheduleError) {
      return NextResponse.json({
        message: error.message,
        issues: [{ path: [error.field], message: error.message }],
      }, { status: 400 });
    }
    if (error instanceof MissingCompanionNoticeError) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }
    if (
      error instanceof StudioEventConflictError ||
      error instanceof StudioGiftConflictError
    ) {
      return NextResponse.json({ message: error.message }, { status: 409 });
    }
    logApiError("Não foi possível salvar o Studio do evento:");
    return NextResponse.json(
      { message: "Não foi possível salvar as alterações do convite." },
      { status: 500 },
    );
  }
}

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/organizador/eventos/[id]/studio", kind: "private",
  authorize: authorizeOrganizerEventRoute,
  body: { type: "json", maxBytes: 1048576 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePATCH);
