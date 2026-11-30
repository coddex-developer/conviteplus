import { z } from "zod";
import GiftItemDB from "@/models/GiftItemDB";

export const giftIdSchema = z.string().regex(/^[a-f0-9]{24}$/i);
const httpsUrl = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1024)]);
export const giftInput = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).default(""),
  quantity: z.number().int().min(1).max(100),
  url: httpsUrl,
  image: httpsUrl,
}).strict();

export async function readGiftList(eventId: string, accountId?: string, organizer = false) {
  const rows = await GiftItemDB.find({ eventId }).sort({ order: 1, _id: 1 }).lean();
  return rows.map((item) => ({
    id: String(item._id), name: item.name, url: item.url ?? "", image: item.image ?? "",
    description: item.description ?? "", order: item.order ?? 0,
    quantity: item.quantity, received: item.received, reserved: item.reservations.length,
    available: item.quantity - item.received - item.reservations.length,
    mine: Boolean(accountId && item.reservations.some((row) => String(row.accountId) === accountId)),
    reservations: organizer ? item.reservations.map((row) => ({ id: String(row._id), name: row.guestName })) : [],
    receivedFrom: organizer ? (item.receivedFrom ?? []).map((row) => ({ id: String(row._id), name: row.guestName })) : [],
  }));
}

export const hasAvailableGift = { $gt: ["$quantity", { $add: ["$received", { $size: "$reservations" }] }] };
