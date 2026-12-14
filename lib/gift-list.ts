import { z } from "zod";
import GiftItemDB from "@/models/GiftItemDB";
import { validPixCopyPaste } from "@/lib/gift-pix";

export const giftIdSchema = z.string().regex(/^[a-f0-9]{24}$/i);
const httpsUrl = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1024)]);
export const giftFields = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).default(""),
  quantity: z.number().int().min(1).max(100),
  url: httpsUrl,
  image: httpsUrl,
  kind: z.enum(["physical", "pix"]).default("physical"),
  pixKey: z.string().trim().max(100).default(""),
  pixQr: httpsUrl.default(""),
  pixCopyPaste: z.string().trim().max(512).default(""),
  suggestedAmount: z.number().int().min(0).max(100000000).default(0),
}).strict();
export function validGiftKind(gift: z.infer<typeof giftFields>) {
  if (gift.kind === "physical") return !gift.pixKey && !gift.pixQr && !gift.pixCopyPaste && !gift.suggestedAmount;
  return gift.quantity === 1 && !gift.url && !gift.image && Boolean(gift.pixKey || gift.pixQr || gift.pixCopyPaste) && (!gift.pixCopyPaste || validPixCopyPaste(gift.pixCopyPaste));
}
export const giftInput = giftFields.refine(validGiftKind, { message: "Confira o tipo do presente e os dados do Pix." });
export const studioGiftInput = giftFields.extend({ id: giftIdSchema.optional() }).refine(validGiftKind, { message: "Confira o tipo do presente e os dados do Pix." });

export async function readGiftList(eventId: string, accountId?: string, organizer = false) {
  const rows = await GiftItemDB.find({ eventId }).sort({ order: 1, _id: 1 }).lean();
  return rows.map((item) => ({
    id: String(item._id), name: item.name, url: item.url ?? "", image: item.image ?? "",
    description: item.description ?? "", order: item.order ?? 0,
    kind: item.kind === "pix" ? "pix" as const : "physical" as const,
    pixKey: item.pixKey ?? "", pixQr: item.pixQr ?? "", pixCopyPaste: item.pixCopyPaste ?? "", suggestedAmount: item.suggestedAmount ?? 0,
    quantity: item.quantity, received: item.received, reserved: item.reservations.length,
    available: item.quantity - item.received - item.reservations.length,
    mine: Boolean(accountId && item.reservations.some((row) => String(row.accountId) === accountId)),
    reservations: organizer ? item.reservations.map((row) => ({ id: String(row._id), name: row.guestName, assisted: row.assisted === true, canRelease: row.assisted === true && !row.accountId, reservedAt: row.reservedAt instanceof Date ? row.reservedAt.toISOString() : null })) : [],
    receivedFrom: organizer ? (item.receivedFrom ?? []).map((row) => ({ id: String(row._id), name: row.guestName, assisted: row.assisted === true, canRelease: row.assisted === true && !row.accountId, reservedAt: row.reservedAt instanceof Date ? row.reservedAt.toISOString() : null })) : [],
  }));
}

export const hasAvailableGift = { $gt: ["$quantity", { $add: ["$received", { $size: "$reservations" }] }] };
