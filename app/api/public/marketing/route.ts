import { withApiContract } from "@/shared/http/contract";
import { NextResponse } from "next/server";
import { connection } from "next/server";
import { readMarketingSettings } from "@/lib/marketing-settings";

async function handleGET() {
  await connection();
  const headers = { "Cache-Control": "no-store, max-age=0" };
  try {
    const settings = await readMarketingSettings();
    return NextResponse.json({
      googleAdsId: settings.googleEnabled ? settings.googleAdsId : "",
      metaPixelId: settings.metaEnabled ? settings.metaPixelId : "",
      googleTrackInviteClick: settings.googleTrackInviteClick,
      metaTrackInviteClick: settings.metaTrackInviteClick,
    }, { headers });
  } catch {
    return NextResponse.json({ googleAdsId: "", metaPixelId: "", googleTrackInviteClick: false, metaTrackInviteClick: false }, { status: 503, headers });
  }
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/public/marketing",
  kind: "asset",
  body: { type: "none" },
  origin: "none",
  rate: "none",
  reason: "Bounded stateless or bundled public response; preserve availability without a database rate dependency.",
  response: "preserve",
  cache: "preserve"
}, handleGET);
