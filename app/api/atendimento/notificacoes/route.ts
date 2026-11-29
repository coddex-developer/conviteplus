import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSupportViewer } from "@/lib/support-auth";
import { supportRoles, type SupportNotice } from "@/lib/support-display";
import SupportTicketDB from "@/models/SupportTicketDB";

export async function GET(request: NextRequest) {
  const role = z.enum(supportRoles).safeParse(request.nextUrl.searchParams.get("role"));
  const viewer = role.success ? await getSupportViewer(request, role.data) : null;
  if (!viewer) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
  const admin = viewer.role === "admin";
  const dateField = admin ? "lastRequesterMessageAt" : "lastAdminMessageAt";
  const filter = { ...viewer.scope, [admin ? "adminUnread" : "requesterUnread"]: true };
  const [count, rows] = await Promise.all([
    SupportTicketDB.countDocuments(filter),
    SupportTicketDB.find(filter).select("subject requesterName requesterRole lastRequesterMessageAt lastAdminMessageAt createdAt")
      .sort({ [dateField]: -1, _id: -1 }).limit(10).lean(),
  ]);
  const notices: SupportNotice[] = rows.map((row) => {
    const at = (admin ? row.lastRequesterMessageAt : row.lastAdminMessageAt) ?? row.createdAt;
    const name = row.requesterName || (row.requesterRole === "guest" ? "Um convidado" : "Um organizador");
    return {
      id: String(row._id),
      title: admin
        ? `${name} ${at.getTime() === row.createdAt.getTime() ? "abriu um novo chamado" : "enviou uma nova mensagem"}`
        : "O suporte enviou uma nova mensagem",
      subject: row.subject,
      at: at.toISOString(),
    };
  });
  return NextResponse.json({ count, notices }, { headers: { "Cache-Control": "private, no-store" } });
}
