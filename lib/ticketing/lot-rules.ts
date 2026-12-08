import {validateRichDocument,richTextToPlain,type RichDocument} from "@/lib/rich-text/document";
export type TicketLotDraft = {
  name: string;
  description?:string;
  descriptionRich?:RichDocument;
  priceCents: number;
  capacity: number;
  maxPerBuyer:number;
  startsAt: Date;
  endsAt: Date;
  entryClosesAt: Date | null;
  predecessorLotId: string | null;
};
export function parseBrlCents(value: string): number | null {
  const text = value.trim();
  if (!/^\d{1,6}(?:[,.]\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
export function validateLotDraft(input: unknown, now = new Date()): TicketLotDraft | null {
  if (!input || typeof input !== "object") return null;
  const row = input as Record<string, unknown>;
  if (typeof row.name !== "string" || typeof row.priceCents !== "number" || typeof row.capacity !== "number") return null;
  if (typeof row.startsAt !== "string" || typeof row.endsAt !== "string") return null;
  const name = row.name.trim();
  const priceCents = row.priceCents;
  const capacity = row.capacity;
  const maxPerBuyer=row.maxPerBuyer??10;
  if(typeof maxPerBuyer!=="number"||!Number.isSafeInteger(maxPerBuyer)||maxPerBuyer<1||maxPerBuyer>10)return null;
  const startsAt = new Date(row.startsAt);
  const endsAt = new Date(row.endsAt);
  if (name.length < 2 || name.length > 80 || !Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 99999999 || !Number.isSafeInteger(capacity) || capacity < 1 || capacity > 100000) return null;
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt || endsAt <= now) return null;
  const rawEntry = row.entryClosesAt;
  if (rawEntry != null && typeof rawEntry !== "string") return null;
  const entryClosesAt = rawEntry ? new Date(rawEntry) : null;
  if (entryClosesAt && (!Number.isFinite(entryClosesAt.getTime()) || entryClosesAt < endsAt)) return null;
  const predecessorLotId = row.predecessorLotId ?? null;
  if (predecessorLotId !== null && (typeof predecessorLotId !== "string" || !/^[a-f0-9]{24}$/i.test(predecessorLotId))) return null;
  const descriptionRich=row.descriptionRich===undefined?undefined:validateRichDocument(row.descriptionRich);
  if(row.descriptionRich!==undefined&&!descriptionRich)return null;
  if(row.description!==undefined&&(typeof row.description!=="string"||row.description.length>10000))return null;
  const description=descriptionRich?richTextToPlain(descriptionRich).slice(0,10000):typeof row.description==="string"?row.description.trim():undefined;
  return { name,...(description!==undefined?{description}:{}),...(descriptionRich?{descriptionRich}:{}), priceCents, capacity,maxPerBuyer, startsAt, endsAt, entryClosesAt, predecessorLotId };
}
