import { adminAuthorizationError } from "@/lib/admin-auth";
import dbConnect from "@/lib/mongodb";
import EventDB from "@/models/EventDB";
import RSVPDB from "@/models/RSVPDB";
import mongoose from "mongoose";
import { NextRequest, NextResponse } from "next/server";

const PAGE_SIZE = 10;

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parsePage(value: string | null) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    const requestedPage = parsePage(request.nextUrl.searchParams.get("page"));
    const search = request.nextUrl.searchParams.get("search")?.trim().slice(0, 100) ?? "";
    const eventFilter = search
      ? {
          $or: ["eventName", "addressOfEvent", "city", "state"].map((field) => ({
            [field]: { $regex: escapeRegex(search), $options: "i" },
          })),
        }
      : {};
    const [total, eventCount] = await Promise.all([
      EventDB.countDocuments(eventFilter),
      EventDB.countDocuments(),
    ]);
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const page = Math.min(requestedPage, pageCount);
    const events = await EventDB.find(eventFilter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean();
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

    const summaryStats = await RSVPDB.aggregate<{
      _id: null;
      confirmedPeople: number;
      pending: number;
    }>([
      {
        $group: {
          _id: null,
          pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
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
    const legacyStats = await EventDB.aggregate<{ _id: null; confirmedPeople: number }>([
      { $project: { guestCount: { $size: { $ifNull: ["$guests", []] } } } },
      { $group: { _id: null, confirmedPeople: { $sum: "$guestCount" } } },
    ]);
    const summary = summaryStats[0];
    const legacyConfirmed = legacyStats[0]?.confirmedPeople ?? 0;

    return NextResponse.json({
      events: events.map(({ guests, ...event }) => {
        const eventStats = statsByEvent.get(String(event._id));
        const legacyCount = guests?.length ?? 0;
        return {
          ...event,
          allowRsvpChanges: event.allowRsvpChanges !== false,
          allowOpenList: event.allowOpenList !== false,
          stats: {
            total: (eventStats?.total ?? 0) + legacyCount,
            pending: eventStats?.pending ?? 0,
            confirmed: (eventStats?.confirmed ?? 0) + legacyCount,
            maybe: eventStats?.maybe ?? 0,
            declined: eventStats?.declined ?? 0,
            confirmedPeople:
              (eventStats?.confirmedPeople ?? 0) + legacyCount,
          },
        };
      }),
      pagination: { page, pageSize: PAGE_SIZE, total, totalPages: pageCount },
      summary: {
        events: eventCount,
        pending: (summary?.pending ?? 0),
        confirmedPeople: (summary?.confirmedPeople ?? 0) + legacyConfirmed,
      },
    });
  } catch (error) {
    console.error("Erro ao carregar eventos do administrador:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar os eventos" },
      { status: 500 },
    );
  }
}
