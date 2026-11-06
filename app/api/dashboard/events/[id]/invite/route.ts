import { adminAuthorizationError } from "@/lib/admin-auth";
import { createInvitationToken } from "@/lib/invitation-token";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json({ message: "ID do evento inválido" }, { status: 400 });
  }
  try {
    return NextResponse.json({ token: createInvitationToken(id) });
  } catch (error) {
    console.error("Não foi possível gerar o link do convite:", error);
    return NextResponse.json(
      { message: "Não foi possível gerar o link do convite" },
      { status: 503 },
    );
  }
}
