import { NextRequest, NextResponse } from "next/server";
import { getAdminSession } from "@/lib/admin-auth";
import { getDatabaseHealth } from "@/lib/database-health";

export async function GET(request: NextRequest) {
  if (!(await getAdminSession(request))) {
    return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });
  }
  try {
    return NextResponse.json(await getDatabaseHealth(), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Não foi possível medir a saúde do banco de dados", error);
    return NextResponse.json(
      { message: "Não foi possível consultar a saúde do banco de dados." },
      { status: 503 },
    );
  }
}
