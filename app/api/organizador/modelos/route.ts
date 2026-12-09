import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getBillingEntitlements } from "@/lib/billing";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import { invitationDesignForClient, invitationDesignSchema } from "@/lib/invitation-design";
import InvitationTemplateDB from "@/models/InvitationTemplateDB";

const Save = z.object({
  name: z.string().trim().min(2).max(100),
  design: invitationDesignSchema,
}).strict();

async function handleGET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const rows = await InvitationTemplateDB.find({ organizationId: scope.organizationId })
    .select("name design").sort({ updatedAt: -1, _id: -1 }).limit(40).lean();
  return NextResponse.json({
    templates: rows.flatMap((row) => {
      const design = invitationDesignForClient(row.design);
      return design ? [{ id: String(row._id), name: row.name, design }] : [];
    }),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

async function handlePOST(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  const entitlements = await getBillingEntitlements(scope.organizationId);
  if (!["active", "cancellation_scheduled"].includes(entitlements.subscriptionStatus)) {
    return NextResponse.json({
      code: "MONTHLY_PLAN_REQUIRED",
      message: "Salvar modelos reutilizáveis faz parte do plano mensal.",
    }, { status: 402 });
  }
  const parsed = Save.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Informe o nome e um visual válido para o modelo." }, { status: 400 });
  }
  try {
    const saved = await InvitationTemplateDB.findOneAndUpdate(
      { organizationId: scope.organizationId, name: parsed.data.name },
      { $set: { design: parsed.data.design } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
    ).select("_id").lean();
    return NextResponse.json({ id: String(saved?._id), name: parsed.data.name }, { status: 201 });
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return NextResponse.json({ message: "Já existe um modelo com este nome." }, { status: 409 });
    }
    logApiError("Não foi possível salvar modelo de convite:");
    return NextResponse.json({ message: "Não foi possível salvar o modelo." }, { status: 500 });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/organizador/modelos", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const POST = withApiContract({
  method: "POST", route: "/api/organizador/modelos", kind: "private",
  async authorize(request) { const actor = await getOrganizerScope(request); return actor ? { subject: String(actor.organizationId) + ":" + String(actor.userId) } : null; },
  body: { type: "json", maxBytes: 524288 }, origin: "same-origin",
  rate: { limit: 60, seconds: 60 },
}, handlePOST);
