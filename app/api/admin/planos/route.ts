import { withApiContract } from "@/shared/http/contract";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import PlanDB from "@/models/PlanDB";
import { decodePlanDocument, encodePlanDocument, PLAN_DOCUMENT_LIMIT } from "@/lib/billing/plan-description";

const planId = z.string().regex(/^[a-f0-9]{24}$/i);
const planFields = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400),
  descriptionRich: z.string().max(PLAN_DOCUMENT_LIMIT).refine(value => !value || Boolean(decodePlanDocument(value)), { message: "Descrição formatada inválida." }).optional(),
  priceCents: z.number().int().min(0).max(10_000_000),
  periodDays: z.number().int().min(1).max(3660),
  creditValidityDays: z.number().int().min(1).max(3660).optional(),
  publicationPeriodDays: z.number().int().min(1).max(3660).optional(),
  maxActiveEvents: z.number().int().min(1).max(10000).nullable(),
  purchaseKind: z.enum(["manual", "monthly", "package"]),
  peoplePerEvent: z.number().int().min(1).max(100000).optional(),
}).strict();

const schema = z.discriminatedUnion("action", [
  planFields.extend({ action: z.literal("create"), purchaseKind: z.enum(["monthly", "package"]) }),
  planFields.extend({ action: z.literal("update"), id: planId }),
  z.object({ action: z.literal("delete"), id: planId }).strict(),
  z.object({ action: z.literal("availability"), id: planId, available: z.boolean() }).strict(),
]);

function normalizePlan(data: z.infer<typeof planFields>) {
  return {
    name: data.name,
    ...(data.descriptionRich ? encodePlanDocument(decodePlanDocument(data.descriptionRich))! : { description: data.description, descriptionRich: "" }),
    priceCents: data.priceCents,
    periodDays: data.purchaseKind === "manual" ? data.periodDays : 30,
    maxActiveEvents: data.maxActiveEvents,
    purchaseKind: data.purchaseKind,
    ...(data.peoplePerEvent !== undefined && { peoplePerEvent: data.peoplePerEvent }),
    creditValidityDays: null,
    publicationPeriodDays: data.purchaseKind === "package" ? (data.publicationPeriodDays ?? 30) : 30,
  };
}

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira os dados do plano." }, { status: 400 });
    const data = parsed.data;
    if ((data.action === "create" || data.action === "update") && data.purchaseKind !== "manual" && (!data.peoplePerEvent || data.priceCents <= 0)) {
      return NextResponse.json({ message: "Ofertas online exigem preço maior que zero e capacidade por evento." }, { status: 400 });
    }
    if ((data.action === "create" || data.action === "update") && data.purchaseKind !== "monthly" && data.maxActiveEvents === null) {
      return NextResponse.json({ message: "Informe o limite para esta modalidade." }, { status: 400 });
    }
    const saved = await withDbTransaction(async (session) => {
      let row;
      let action;
      switch (data.action) {
        case "create":
          row = await new PlanDB(normalizePlan(data)).save({ session });
          action = "plan.create";
          break;
        case "update":
          row = await PlanDB.findOneAndUpdate({ _id: data.id, deletedAt: null, purchaseKind: data.purchaseKind }, {
            $set: normalizePlan(data),
            ...(data.peoplePerEvent === undefined && { $unset: { peoplePerEvent: 1 } }),
          }, { session, runValidators: true });
          action = "plan.update";
          break;
        case "delete":
          row = await PlanDB.findOneAndUpdate({ _id: data.id, deletedAt: null }, { $set: { available: false, deletedAt: new Date() } }, { session });
          action = "plan.delete";
          break;
        case "availability":
          row = await PlanDB.findOneAndUpdate({ _id: data.id, deletedAt: null }, { $set: { available: data.available } }, { session });
          action = data.available ? "plan.enable" : "plan.disable";
          break;
      }
      if (!row) return false;
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: row._id, action }, session);
      return true;
    });
    return saved ? NextResponse.json({ saved }) : NextResponse.json({ message: "Plano não encontrado." }, { status: 404 });
  } catch {
    return NextResponse.json({ message: "Não foi possível salvar o plano." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/planos", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 65536 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
