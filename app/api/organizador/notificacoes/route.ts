import { NextRequest, NextResponse } from "next/server";
import { getOrganizerScope, organizerAuthorizationError } from "@/lib/organizer-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import ParticipationRequestDB from "@/models/ParticipationRequestDB";

export async function GET(request: NextRequest) {
  const scope = await getOrganizerScope(request);
  if (!scope) return organizerAuthorizationError();
  try {
    await dbConnect();
    const events = await EventDB.find({ organizationId: scope.organizationId, archivedAt: null }).select("_id").lean();
    const pending = await ParticipationRequestDB.countDocuments({ eventId: { $in: events.map(event => event._id) }, status: "pending" });
    return NextResponse.json({ pending }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ message: "Não foi possível carregar os pedidos." }, { status: 500 });
  }
}
