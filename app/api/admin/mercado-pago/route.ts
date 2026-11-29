import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { encryptAdminSecret } from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { mercadoPagoMode, mercadoPagoRequest } from "@/lib/mercado-pago";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";

const settingsSchema = z.object({
  mode: mercadoPagoMode, accessToken: z.string().trim().min(16).max(500),
  webhookSecret: z.string().trim().min(16).max(500),
}).strict();
const accountSchema = z.object({ id: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]), tags: z.array(z.string()).optional() });

export async function PUT(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const body = settingsSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return NextResponse.json({ message: "Informe o Access Token e o segredo do webhook." }, { status: 400 });
    const { mode, accessToken, webhookSecret } = body.data;
    if (mode === "production" && accessToken.startsWith("TEST-")) {
      return NextResponse.json({ message: "Use as credenciais de produção nesse ambiente." }, { status: 400 });
    }
    const response = await mercadoPagoRequest("/users/me", accessToken);
    const account = accountSchema.safeParse(await response.json().catch(() => null));
    if (!response.ok || !account.success) return NextResponse.json({ message: "O Mercado Pago não reconheceu o token." }, { status: 422 });
    const testSeller = account.data.tags?.includes("test_user") ?? false;
    if ((mode === "test" && !testSeller && !accessToken.startsWith("TEST-")) || (mode === "production" && testSeller)) {
      return NextResponse.json({ message: "O token e a conta devem corresponder ao ambiente escolhido." }, { status: 422 });
    }
    await withDbTransaction(async (session) => {
      const saved = await MercadoPagoSettingsDB.findOneAndUpdate({ mode }, { $set: {
        tokenEncrypted: encryptAdminSecret(accessToken), webhookSecretEncrypted: encryptAdminSecret(webhookSecret),
        collectorId: String(account.data.id), testSeller, checkedAt: new Date(),
      } }, { upsert: true, returnDocument: "after", session, runValidators: true });
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: saved._id, action: `mercado_pago.credentials_${mode}` }, session);
    });
    return NextResponse.json({ saved: true });
  } catch {
    return NextResponse.json({ message: "Não foi possível testar e salvar as credenciais." }, { status: 502 });
  }
}
