import { withApiContract, logApiError } from "@/shared/http/contract";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { DEFAULT_BRAND_NAME } from "@/lib/brand-presentation";
import { readBrandLogo, readBrandSettings } from "@/lib/brand-logo";

const headers = { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

async function handleGET(request: Request) {
  const v=new URL(request.url).searchParams.get("variant");
  if(v==="identity"){
    let name=DEFAULT_BRAND_NAME,showName=false;
    try{const {presentation}=await readBrandSettings();name=presentation.name??DEFAULT_BRAND_NAME;showName=presentation.showName??false;}catch{logApiError("/api/public/brand-logo");}
    return Response.json({name,showName},{headers});
  }
  const variant=v==="icon"||v==="original"||v==="email"?v:"full";const icon=variant==="icon";
  try {
    const logo = await readBrandLogo(variant);
    if (logo) return new Response(null, { status: 307, headers: { ...headers, Location: logo } });
  } catch {
    logApiError("/api/public/brand-logo");
  }
  // The original assets remain bundled as the default, even if the database is unavailable.
  const bytes = await readFile(join(process.cwd(), "public", "images", icon ? "logoIcon.png" : "logo.png"));
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/png" } });
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/public/brand-logo",
  kind: "asset",
  body: { type: "none" },
  origin: "none",
  rate: "none",
  reason: "Bounded stateless or bundled public response; preserve availability without a database rate dependency.",
  response: "preserve",
  cache: "preserve"
}, handleGET);
