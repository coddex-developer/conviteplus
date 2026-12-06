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

export type MarketingProvider = "google-ads" | "meta-pixel";
export type ProviderSettings = { id: string; enabled: boolean; trackInviteClick: boolean; verifiedAt: string | null; testStartedAt: string | null };
export const providers = ["google-ads", "meta-pixel"] as const;
export function isMarketingProvider(value: string): value is MarketingProvider {
  return value === "google-ads" || value === "meta-pixel";
}
export function providerFields(provider: MarketingProvider) {
  return provider === "google-ads"
    ? { id: "googleAdsId", enabled: "googleEnabled", track: "googleTrackInviteClick", verified: "googleVerifiedAt", test: "googleTestStartedAt" } as const
    : { id: "metaPixelId", enabled: "metaEnabled", track: "metaTrackInviteClick", verified: "metaVerifiedAt", test: "metaTestStartedAt" } as const;
}
export function validProviderId(provider: MarketingProvider, id: string) {
  return provider === "google-ads" ? /^AW-\d{5,20}$/.test(id) : /^\d{5,25}$/.test(id);
}
export const testWindowMs = 30 * 60 * 1000;
export async function readProviderSettings(provider: MarketingProvider): Promise<ProviderSettings> {
  await dbConnect();
  const fields = providerFields(provider);
  const row = await MarketingSettingsDB.findOne({ key: "primary" }).lean();
  const rawId = row?.[fields.id] ?? "";
  const id = validProviderId(provider, rawId) ? rawId : "";
  const verified = row?.[fields.verified];
  const test = row?.[fields.test];
  return {
    id, enabled: Boolean(id && verified && row?.[fields.enabled]),
    trackInviteClick: row?.[fields.track] ?? row?.trackInviteClick ?? true,
    verifiedAt: id && verified ? verified.toISOString() : null,
    testStartedAt: id && test ? test.toISOString() : null,
  };
}
export async function readMarketingSettings() {
  const [google, meta] = await Promise.all([readProviderSettings("google-ads"), readProviderSettings("meta-pixel")]);
  return { googleEnabled: google.enabled, googleAdsId: google.id, metaEnabled: meta.enabled, metaPixelId: meta.id,
    googleTrackInviteClick: google.trackInviteClick, metaTrackInviteClick: meta.trackInviteClick,
    trackInviteClick: google.trackInviteClick || meta.trackInviteClick };
}
