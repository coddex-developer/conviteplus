import {validateRichDocument,richTextToPlain} from "@/lib/rich-text/document";
export const TICKET_REVIEW_VERSION = 1;
export const TICKET_APPEARANCES = ["classic", "night", "festival"] as const;
export type TicketAppearance = (typeof TICKET_APPEARANCES)[number];
export function isTicketAppearance(value: unknown): value is TicketAppearance {
  return typeof value === "string" && TICKET_APPEARANCES.some(style => style === value);
}
export function normalizeTicketAppearance(value: unknown): TicketAppearance {
  return isTicketAppearance(value) ? value : "classic";
}
export type ReviewLot = { capacity: number; priceCents: number; startsAt: Date | string; endsAt: Date | string; entryClosesAt?: Date | string | null; status: string };
export function checkTicketDraft(capacity: number, closes: Date | string, lots: ReviewLot[], now = new Date()) {
  const end = new Date(closes).getTime();
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 100000 || !Number.isFinite(end) || end <= now.getTime()) return "INVALID_CONFIG";
  const selected = lots.filter(lot => lot.status === "draft" || lot.status === "active");
  if (!selected.length) return "NO_LOTS";
  if (selected.length > 100) return "INVALID_LOT";
  let seats = 0;
  for (const lot of selected) {
    const start = new Date(lot.startsAt).getTime(), finish = new Date(lot.endsAt).getTime();
    if (!Number.isSafeInteger(lot.capacity) || lot.capacity < 1 || !Number.isSafeInteger(lot.priceCents) || lot.priceCents < 0 || lot.priceCents > 99999999 || !Number.isFinite(start) || !Number.isFinite(finish) || start >= finish || finish <= now.getTime() || finish > end) return "INVALID_LOT";
    if (lot.entryClosesAt) { const entry = new Date(lot.entryClosesAt).getTime(); if (!Number.isFinite(entry) || entry < finish) return "INVALID_LOT"; }
    seats += lot.capacity;
  }
  if (seats > capacity) return "CAPACITY_EXCEEDED";
  return null;
}
export function validTicketReview(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const body = value as Record<string, unknown>;
  if ((Object.keys(body).some(key => !["accepted","version","organizerDisplayName","publicRules","publicRulesRich","configUpdatedAt","ticketAppearance"].includes(key)) || (body.ticketAppearance !== undefined && !isTicketAppearance(body.ticketAppearance))) || body.accepted !== true || body.version !== TICKET_REVIEW_VERSION || typeof body.organizerDisplayName !== "string" || typeof body.publicRules !== "string" || typeof body.configUpdatedAt !== "string") return null;
  const publicRulesRich=body.publicRulesRich===undefined?undefined:validateRichDocument(body.publicRulesRich);
  if(body.publicRulesRich!==undefined&&!publicRulesRich)return null;
  const organizerDisplayName = body.organizerDisplayName.trim(), publicRules = publicRulesRich?richTextToPlain(publicRulesRich).slice(0,10000):body.publicRules.trim();
  const configUpdatedAt = new Date(body.configUpdatedAt);
  if (organizerDisplayName.length < 2 || organizerDisplayName.length > 100 || publicRules.length < 10 || publicRules.length > 10000 || !Number.isFinite(configUpdatedAt.getTime())) return null;
  return { organizerDisplayName, publicRules, ...(publicRulesRich?{publicRulesRich}:{}), configUpdatedAt, ticketAppearance: normalizeTicketAppearance(body.ticketAppearance) };
}
