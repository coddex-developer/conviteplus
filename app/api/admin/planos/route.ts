
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import PlanDB from "@/models/PlanDB";

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(2).max(100), description: z.string().trim().max(400),
    priceCents: z.number().int().min(0).max(10_000_000), periodDays: z.number().int().min(1).max(3660),
    creditValidityDays: z.number().int().min(1).max(3660).optional(),
    publicationPeriodDays: z.number().int().min(1).max(3660).optional(),
    maxActiveEvents: z.number().int().min(1).max(10000),
    purchaseKind: z.enum(["manual", "monthly", "package"]).default("manual"),
    peoplePerEvent: z.number().int().min(1).max(100000).optional() }).strict(),
  z.object({ action: z.literal("availability"), id: z.string().regex(/^[a-f0-9]{24}$/i), available: z.boolean() }).strict(),
]);

export async function POST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira os dados do plano." }, { status: 400 });
    const data = parsed.data;
    if (data.action === "create" && data.purchaseKind !== "manual" && (!data.peoplePerEvent || data.priceCents <= 0)) {
      return NextResponse.json({ message: "Ofertas online exigem preço maior que zero e capacidade por evento." }, { status: 400 });
    }
    const saved = await withDbTransaction(async (session) => {
      const row = data.action === "create"
        ? await new PlanDB({ name: data.name, description: data.description, priceCents: data.priceCents,
          periodDays: data.purchaseKind === "manual" ? data.periodDays : 30, maxActiveEvents: data.maxActiveEvents,
          purchaseKind: data.purchaseKind, peoplePerEvent: data.peoplePerEvent,
          creditValidityDays: data.purchaseKind === "package" ? (data.creditValidityDays ?? data.periodDays) : 30,
          publicationPeriodDays: data.purchaseKind === "package" ? (data.publicationPeriodDays ?? 30) : 30,
        }).save({ session })
        : await PlanDB.findByIdAndUpdate(data.id, { $set: { available: data.available } }, { session });
      if (!row) return false;
      const action = data.action === "create" ? "plan.create" : data.available ? "plan.enable" : "plan.disable";
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: row._id, action }, session);
      return true;
    });
    return saved ? NextResponse.json({ saved }) : NextResponse.json({ message: "Plano não encontrado." }, { status: 404 });
  } catch {
    return NextResponse.json({ message: "Não foi possível salvar o plano." }, { status: 500 });
  }
}
