import { withApiContract } from "@/shared/http/contract";

import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { recordAudit } from "@/lib/audit";
import { dateStringInTimeZone } from "@/lib/timezone";
import { withDbTransaction } from "@/lib/db-transaction";
import OrganizationDB from "@/models/OrganizationDB";
import PaymentDB from "@/models/PaymentDB";

const schema = z.object({
  organizationId: z.string().regex(/^[a-f0-9]{24}$/i),
  reference: z.string().trim().min(3).max(120),
  amountCents: z.number().int().min(1).max(10_000_000),
  receivedAt: z.iso.date(),
}).strict();

async function handlePOST(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira os dados do pagamento." }, { status: 400 });
    const data = parsed.data;
    const receivedAt = new Date(data.receivedAt + "T12:00:00.000Z");
    const today = dateStringInTimeZone();
    if (data.receivedAt > today) return NextResponse.json({ message: "A data do recebimento precisa ser hoje ou anterior." }, { status: 400 });
    await PaymentDB.init();
    const payment = await withDbTransaction(async (session) => {
      if (!(await OrganizationDB.exists({ _id: data.organizationId }).session(session))) return null;
      const row = await new PaymentDB({ ...data, receivedAt }).save({ session });
      await recordAudit({ actorId: actor.id, role: "admin", organizationId: data.organizationId, resourceId: row._id, action: "payment.record" }, session);
      return row;
    });
    return payment ? NextResponse.json({ id: String(payment._id) }, { status: 201 }) : NextResponse.json({ message: "Organização não encontrada." }, { status: 404 });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
      return NextResponse.json({ message: "Esta referência já foi registrada para a organização." }, { status: 409 });
    }
    return NextResponse.json({ message: "Não foi possível registrar o pagamento." }, { status: 500 });
  }
}

export const POST = withApiContract({
  method: "POST", route: "/api/admin/pagamentos", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePOST);
