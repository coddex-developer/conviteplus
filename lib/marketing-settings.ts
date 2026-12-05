import { z } from "zod";
import dbConnect from "@/lib/mongodb";
import MarketingSettingsDB from "@/models/MarketingSettingsDB";

export const marketingSettingsSchema = z.object({
  googleEnabled: z.boolean(),
  googleAdsId: z.string().trim().regex(/^(AW-\d{5,20})?$/),
  metaEnabled: z.boolean(),
  metaPixelId: z.string().trim().regex(/^\d{0,25}$/),
  trackInviteClick: z.boolean(),
}).strict().refine(v => !v.googleEnabled || /^AW-\d{5,20}$/.test(v.googleAdsId), { message: "Informe o ID AW do Google Ads." })
  .refine(v => !v.metaEnabled || /^\d{5,25}$/.test(v.metaPixelId), { message: "Informe o ID numérico do Pixel da Meta." });

export type MarketingSettings = z.infer<typeof marketingSettingsSchema>;
export const marketingDefaults: MarketingSettings = { googleEnabled: false, googleAdsId: "", metaEnabled: false, metaPixelId: "", trackInviteClick: true };

export async function readMarketingSettings(): Promise<MarketingSettings> {
  await dbConnect();
  const row = await MarketingSettingsDB.findOne({ key: "primary" }).select("googleEnabled googleAdsId metaEnabled metaPixelId trackInviteClick").lean();
  if (!row) return marketingDefaults;
  const parsed = marketingSettingsSchema.safeParse({ googleEnabled: row.googleEnabled, googleAdsId: row.googleAdsId, metaEnabled: row.metaEnabled, metaPixelId: row.metaPixelId, trackInviteClick: row.trackInviteClick });
  return parsed.success ? parsed.data : marketingDefaults;
}
