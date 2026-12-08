import { withApiContract } from "@/shared/http/contract";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import dbConnect from "@/lib/mongodb";
import { syncMercadoPagoPayment } from "@/lib/mercado-pago-payment-sync";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";

const schema = z.object({
  orderId: z.string().regex(/^[a-f0-9]{24}$/i),
  paymentId: z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/).optional(),
}).strict();

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Informe um pedido válido." }, { status: 400 });
    await dbConnect();
    const order = await CheckoutOrderDB.findById(parsed.data.orderId).lean();
    if (!order) return NextResponse.json({ message: "Pedido não encontrado." }, { status: 404 });

    const checked = await syncMercadoPagoPayment(order, parsed.data.paymentId);
    await recordAudit({
      actorId: actor.id, role: "admin", organizationId: order.organizationId,
      resourceId: new mongoose.Types.ObjectId(parsed.data.orderId), action: "payment.reprocess",
      reason: checked ? "Consulta ao Mercado Pago concluída" : "Sem alteração (estado final, limite de consultas ou sem pagamento localizado)",
    });
    const current = await CheckoutOrderDB.findById(order._id).select("paymentState").lean();
    return NextResponse.json({ checked, paymentState: current?.paymentState ?? order.paymentState });
  } catch {
    return NextResponse.json({ message: "Não foi possível consultar o pagamento." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/pagamentos/reprocessar", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
