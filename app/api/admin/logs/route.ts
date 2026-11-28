import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";
import { adminAuthorizationError } from "@/lib/admin-auth";
import AuditLogDB from "@/models/AuditLogDB";

export async function GET(request: NextRequest) {
  const denied = await adminAuthorizationError(request);
  if (denied) return denied;

  const organizationId = request.nextUrl.searchParams.get("organizationId");
  const resourceId = request.nextUrl.searchParams.get("resourceId");
  if ([organizationId, resourceId].some((id) => id !== null && !mongoose.isObjectIdOrHexString(id))) {
    return NextResponse.json({ message: "Confira os filtros informados." }, { status: 400 });
  }

  try {
    const entries = await AuditLogDB.find({
      ...(organizationId ? { organizationId } : {}),
      ...(resourceId ? { resourceId } : {}),
    }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
    return NextResponse.json({ entries }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("Não foi possível consultar a auditoria", error);
    return NextResponse.json({ message: "Não foi possível consultar a auditoria." }, { status: 500 });
  }
}
