import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { getGoogleOAuthSettings, getSmtpSettings } from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { FEATURES, listFeatures } from "@/lib/feature-flags";
import { isSmtpConfigured } from "@/lib/smtp";
import FeatureFlagDB from "@/models/FeatureFlagDB";

const Update = z.object({
  key: z.enum(FEATURES_KEYS()),
  enabled: z.boolean(),
  reason: z.string().trim().min(5).max(300),
}).strict();

function FEATURES_KEYS() {
  return Object.keys(FEATURES) as [keyof typeof FEATURES, ...(keyof typeof FEATURES)[]];
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await getAdminSession(request);
    if (!admin) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const parsed = Update.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ message: "Confira a funcionalidade e o motivo." }, { status: 400 });
    const data = parsed.data;
    if (data.enabled && data.key === "googleGuest" && !(await getGoogleOAuthSettings(true)).enabled) {
      return NextResponse.json({ message: "Ative uma configuração válida de Google OAuth primeiro." }, { status: 409 });
    }
    if (data.enabled && (data.key === "emailReminders" || data.key === "emailBroadcasts")) {
      const smtp = await getSmtpSettings();
      if (!smtp.enabled || !isSmtpConfigured(smtp)) return NextResponse.json({ message: "Valide e ative o transporte SMTP primeiro." }, { status: 409 });
    }
    await withDbTransaction(async (session) => {
      const flag = await FeatureFlagDB.findOneAndUpdate({ key: data.key },
        { $set: { enabled: data.enabled, reason: data.reason, changedBy: admin.id } },
        { upsert: true, new: true, session, runValidators: true });
      await recordAudit({ actorId: admin.id, role: "admin", resourceId: flag._id, action: "feature.update", reason: data.reason }, session);
    });
    return NextResponse.json({ features: await listFeatures() });
  } catch {
    return NextResponse.json({ message: "Não foi possível atualizar a funcionalidade." }, { status: 500 });
  }
}
