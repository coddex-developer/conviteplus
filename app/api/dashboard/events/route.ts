import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    const events = await EventDB.find().sort({ createdAt: -1 }).lean();
    const stats = await RSVPDB.aggregate<{
      _id: mongoose.Types.ObjectId;
      total: number;
      pending: number;
      confirmed: number;
      maybe: number;
      declined: number;
      confirmedPeople: number;
    }>([
      { $match: { eventId: { $in: events.map((event) => event._id) } } },
      {
        $group: {
          _id: "$eventId",
          total: { $sum: 1 },
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
          confirmed: { $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] } },
          maybe: { $sum: { $cond: [{ $eq: ["$status", "maybe"] }, 1, 0] } },
          declined: { $sum: { $cond: [{ $eq: ["$status", "declined"] }, 1, 0] } },
          confirmedPeople: {
            $sum: {
              $cond: [
                { $eq: ["$status", "confirmed"] },
                { $add: [1, "$companionCount"] },
                0,
              ],
            },
          },
        },
      },
    ]);
    const statsByEvent = new Map(stats.map((item) => [String(item._id), item]));

    return NextResponse.json(events.map(({ guests, ...event }) => {
      const eventStats = statsByEvent.get(String(event._id));
      const legacyConfirmed = guests?.length ?? 0;
      return {
        ...event,
        allowRsvpChanges: event.allowRsvpChanges !== false,
        allowOpenList: event.allowOpenList !== false,
        stats: {
          total: (eventStats?.total ?? 0) + legacyConfirmed,
          pending: eventStats?.pending ?? 0,
          confirmed: (eventStats?.confirmed ?? 0) + legacyConfirmed,
          maybe: eventStats?.maybe ?? 0,
          declined: eventStats?.declined ?? 0,
          confirmedPeople:
            (eventStats?.confirmedPeople ?? 0) + legacyConfirmed,
        },
      };
    }));
  } catch (error) {
    console.error("Erro ao carregar eventos do administrador:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os eventos" },
      { status: 500 },
    );
  }
}
