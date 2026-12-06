import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readBrandLogo } from "@/lib/brand-logo";

const headers = { "Cache-Control": "no-store, max-age=0", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  const icon = new URL(request.url).searchParams.get("variant") === "icon";
  try {
    const logo = await readBrandLogo();
    if (logo) return new Response(null, { status: 307, headers: { ...headers, Location: logo } });
  } catch (error) {
    console.error("Não foi possível consultar a identidade visual:", error);
  }
  // The original assets remain bundled as the default, even if the database is unavailable.
  const bytes = await readFile(join(process.cwd(), "public", "images", icon ? "logoIcon.png" : "logo.png"));
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/png" } });
}
