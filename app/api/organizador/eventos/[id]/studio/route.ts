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
import { readOrganizerStudioDraft, saveOrganizerStudioDraft, discardOrganizerStudioDraft, StudioDraftConflict } from "@/lib/organizer-studio-draft";
import { studioDraftWriteSchema, studioDraftDiscardSchema } from "@/lib/studio-draft-schema";

const StudioSave = EventSchema.omit({ published: true }).extend({
  image: EventSchema.shape.image.refine(validOrganizerImage, {
    message: "Informe um link HTTPS de imagem.",
  }),
  localCoverPending: z.boolean().optional(),
  invitationVersion: z.number().int().nonnegative(),
  design: invitationDesignSchema,
  publishDesign: z.boolean().default(false),
  gifts: z.array(studioGiftInput).max(100).default([]),
  draftVersion: z.number().int().nonnegative().optional(),
  baseFingerprint: z.string().regex(/^[a-f0-9]{64}$/).optional(),
}).strict().refine(value => (value.draftVersion === undefined) === (value.baseFingerprint === undefined), { message: "Informe a versão e a origem do rascunho juntas." });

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
      draftVersion,
      baseFingerprint,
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
      draftVersion !== undefined && baseFingerprint ? { version: draftVersion, baseFingerprint } : undefined,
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

type StudioContext = { params: Promise<{ id: string }> };
type OrganizerScope = NonNullable<Awaited<ReturnType<typeof getOrganizerScope>>>;
async function withPrivateDraftScope(request: NextRequest, { params }: StudioContext,
  operation: (scope: OrganizerScope, id: string) => Promise<unknown>) {
  try {
    const scope = await getOrganizerScope(request);
    if (!scope) return organizerAuthorizationError();
    if (!await featureEnabled("inviteEditor")) return NextResponse.json({ message: "A personalização de convites está indisponível." }, { status: 403 });
    const { id } = await params;
    if (!mongoose.isObjectIdOrHexString(id)) return NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
    const result = await operation(scope, id);
    if (result instanceof NextResponse) return result;
    return result ? NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } })
      : NextResponse.json({ message: "Evento não encontrado." }, { status: 404 });
  } catch (error) {
    if (error instanceof StudioDraftConflict) return NextResponse.json({ code: error.code, message: error.message }, { status: 409 });
    if (error instanceof ImageOwnershipError) return NextResponse.json({ message: error.message }, { status: 403 });
    logApiError("organizer.studio_draft");
    return NextResponse.json({ message: "Não foi possível salvar o rascunho. Suas alterações continuam neste navegador." }, { status: 500 });
  }
}
async function handleGET(request: NextRequest, context: StudioContext) {
  return withPrivateDraftScope(request, context, readOrganizerStudioDraft);
}
async function handlePUT(request: NextRequest, context: StudioContext) {
  return withPrivateDraftScope(request, context, async (scope, id) => {
    const parsed = studioDraftWriteSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira os dados do rascunho.", issues: parsed.error.issues }, { status: 400 });
    return saveOrganizerStudioDraft(scope, id, parsed.data);
  });
}
async function handleDELETE(request: NextRequest, context: StudioContext) {
  return withPrivateDraftScope(request, context, async (scope, id) => {
    const parsed = studioDraftDiscardSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira a versão do rascunho." }, { status: 400 });
    return discardOrganizerStudioDraft(scope, id, parsed.data.version);
  });
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/eventos/[id]/studio", kind: "private",
  authorize: authorizeOrganizerEventRoute, body: { type: "none" }, origin: "none", rate: { limit: 120, seconds: 60 },
}, handleGET);
export const PUT = withApiContract({
  method: "PUT", route: "/api/organizador/eventos/[id]/studio", kind: "private",
  authorize: authorizeOrganizerEventRoute, body: { type: "json", maxBytes: 1048576 }, origin: "same-origin", rate: { limit: 60, seconds: 60 },
}, handlePUT);
export const DELETE = withApiContract({
  method: "DELETE", route: "/api/organizador/eventos/[id]/studio", kind: "private",
  authorize: authorizeOrganizerEventRoute, body: { type: "json", maxBytes: 512 }, origin: "same-origin", rate: { limit: 15, seconds: 60 },
}, handleDELETE);
