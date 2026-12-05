import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { marketingSettingsSchema, readMarketingSettings } from "@/lib/marketing-settings";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import MarketingSettingsDB from "@/models/MarketingSettingsDB";

const headers = { "Cache-Control": "private, no-store" };
export async function GET(request: NextRequest) {
  try {
    if (!(await getAdminSession(request))) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401, headers });
    return NextResponse.json(await readMarketingSettings(), { headers });
  } catch { return NextResponse.json({ message: "Configuração indisponível." }, { status: 503, headers }); }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getAdminSession(request);
    if (!admin) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401, headers });
    if (request.headers.get("sec-fetch-site") === "cross-site" || !request.headers.get("content-type")?.startsWith("application/json"))
      return NextResponse.json({ message: "Solicitação inválida." }, { status: 403, headers });
    const data = marketingSettingsSchema.safeParse(await request.json().catch(() => null));
    if (!data.success) return NextResponse.json({ message: "Confira os identificadores de publicidade." }, { status: 400, headers });
    await MarketingSettingsDB.init();
    await withDbTransaction(async session => {
      const row = await MarketingSettingsDB.findOneAndUpdate({ key: "primary" }, { $set: data.data, $setOnInsert: { key: "primary" } },
        { upsert: true, new: true, runValidators: true, session });
      if (!row) throw new Error("Settings update failed");
      await recordAudit({ actorId: admin.id, role: "admin", resourceId: row._id, action: "marketing.settings.update" }, session);
    });
    return NextResponse.json({ saved: true }, { headers });
  } catch { return NextResponse.json({ message: "Não foi possível salvar as configurações." }, { status: 503, headers }); }
}
