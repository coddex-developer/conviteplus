import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { MAX_BRAND_LOGO_DATA_LENGTH, readBrandLogo, uploadBrandLogo, validBrandLogoData } from "@/lib/brand-logo";
import { withDbTransaction } from "@/lib/db-transaction";
import { recordAudit } from "@/lib/audit";
import AdminSettingsDB from "@/models/AdminSettingsDB";
import dbConnect from "@/lib/mongodb";

const headers = { "Cache-Control": "private, no-store" };

async function handleGET(request: NextRequest) {
  try {
    if (!await getAdminSession(request)) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401, headers });
    return NextResponse.json({ customized: Boolean(await readBrandLogo()) }, { headers });
  } catch {
    return NextResponse.json({ message: "Não foi possível consultar a logo." }, { status: 500, headers });
  }
}

async function handlePATCH(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401, headers });
    // Reject cross-origin writes using browser cookies.
    const origin = request.headers.get("origin");
    if (origin && origin !== request.nextUrl.origin) return NextResponse.json({ message: "Origem inválida." }, { status: 403, headers });
    if (!request.headers.get("content-type")?.includes("application/json")) return NextResponse.json({ message: "Envie JSON." }, { status: 415, headers });
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BRAND_LOGO_DATA_LENGTH + 100) {
      return NextResponse.json({ message: "Imagem muito grande." }, { status: 413, headers });
    }
    const raw = await request.text();
    if (raw.length > MAX_BRAND_LOGO_DATA_LENGTH + 100) return NextResponse.json({ message: "Imagem muito grande." }, { status: 413, headers });
    let parsed: unknown;
    try { parsed = JSON.parse(raw); } catch { return NextResponse.json({ message: "Dados inválidos." }, { status: 400, headers }); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return NextResponse.json({ message: "Dados inválidos." }, { status: 400, headers });
    const input = parsed as Record<string, unknown>;
    const reset = input.reset === true && Object.keys(input).length === 1;
    const valid = Object.keys(input).length === 1 && validBrandLogoData(input.logo);
    if (!reset && !valid) return NextResponse.json({ message: "Selecione uma imagem válida." }, { status: 400, headers });
    let logo = "";
    if (!reset) {
      try { logo = await uploadBrandLogo(input.logo as string); }
      catch  { logApiError("/api/admin/branding"); return NextResponse.json({ message: "Não foi possível enviar a logo. Confira a configuração do Cloudinary." }, { status: 502, headers }); }
    }
    await dbConnect();
    await withDbTransaction(async (session) => {
      const saved = await AdminSettingsDB.findOneAndUpdate({ key: "primary" }, {
        $set: { brandLogoUrl: logo }, $setOnInsert: { key: "primary" },
      }, { upsert: true, new: true, runValidators: true, session });
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: saved._id, action: reset ? "branding.logo.reset" : "branding.logo.update" }, session);
    });
    return NextResponse.json({ customized: Boolean(logo), message: reset ? "Logo original restaurada." : "Logo atualizada em toda a plataforma." }, { headers });
  } catch  {
    logApiError("/api/admin/branding");
    return NextResponse.json({ message: "Não foi possível salvar a logo." }, { status: 500, headers });
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/admin/branding", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/branding", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 900100 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
