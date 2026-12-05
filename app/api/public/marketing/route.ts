import { NextResponse } from "next/server";
import { connection } from "next/server";
import { readMarketingSettings } from "@/lib/marketing-settings";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store, max-age=0" };
  try {
    const settings = await readMarketingSettings();
    return NextResponse.json({
      googleAdsId: settings.googleEnabled ? settings.googleAdsId : "",
      metaPixelId: settings.metaEnabled ? settings.metaPixelId : "",
      trackInviteClick: settings.trackInviteClick,
    }, { headers });
  } catch {
    return NextResponse.json({ googleAdsId: "", metaPixelId: "", trackInviteClick: false }, { status: 503, headers });
  }
}
