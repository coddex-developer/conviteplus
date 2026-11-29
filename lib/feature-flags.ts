import dbConnect from "@/lib/mongodb";
import FeatureFlagDB from "@/models/FeatureFlagDB";

export const FEATURES = {
  googleGuest: { title: "Acesso com Google", description: "Permite acesso de convidados e organizadores com Google.", enabled: true },
  emailReminders: { title: "Lembretes por e-mail", description: "Controla lembretes agendados e de acompanhamento.", enabled: true },
  emailBroadcasts: { title: "Avisos por e-mail", description: "Permite enviar avisos manuais aos convidados.", enabled: true },
  inviteEditor: { title: "Editor visual", description: "Permite editar e publicar novas versões dos convites.", enabled: true },
  individualInvitations: { title: "Convites individuais", description: "Permite emitir novos links por destinatário.", enabled: true },
} as const;

export type FeatureKey = keyof typeof FEATURES;

export async function featureEnabled(key: FeatureKey) {
  await dbConnect();
  const row = await FeatureFlagDB.findOne({ key }).select("enabled").lean<{ enabled: boolean }>();
  return row?.enabled ?? FEATURES[key].enabled;
}

export async function listFeatures() {
  await dbConnect();
  const rows = await FeatureFlagDB.find().lean<{ key: string; enabled: boolean; reason?: string; updatedAt?: Date; changedBy?: unknown }[]>();
  const overrides = new Map(rows.map((row) => [row.key, row]));
  return (Object.keys(FEATURES) as FeatureKey[]).map((key) => {
    const saved = overrides.get(key);
    return {
      key, ...FEATURES[key], enabled: saved?.enabled ?? FEATURES[key].enabled,
      reason: saved?.reason ?? "", updatedAt: saved?.updatedAt?.toISOString() ?? null,
      changedBy: saved?.changedBy ? String(saved.changedBy) : null,
    };
  });
}
