import { getGoogleOAuthSettings } from "@/lib/admin-settings";
import { NextResponse } from "next/server";

export async function GET() {
  try {
    const settings = await getGoogleOAuthSettings();
    return NextResponse.json(
      { enabled: settings.enabled, clientId: settings.enabled ? settings.clientId : "" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Erro ao consultar disponibilidade do Google OAuth:", error);
    return NextResponse.json(
      { message: "Não foi possível consultar a autenticação Google" },
      { status: 503 },
    );
  }
}
