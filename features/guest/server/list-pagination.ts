import { z } from "zod";

const positionSchema = z.object({
  at: z.iso.datetime(),
  id: z.string().regex(/^[a-f0-9]{24}$/i),
}).strict();
const dashboardSchema = z.object({
  version: z.literal(1),
  responses: positionSchema.nullable(),
  requests: positionSchema.nullable(),
  responsesDone: z.boolean(),
  requestsDone: z.boolean(),
}).strict();
type Position = z.infer<typeof positionSchema>;
export type GuestDashboardCursor = z.infer<typeof dashboardSchema>;

function decode(raw: string) {
  if (raw.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(raw)) throw Error("INVALID_CURSOR");
  const bytes = Buffer.from(raw, "base64url");
  if (bytes.toString("base64url") !== raw) throw Error("INVALID_CURSOR");
  return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
}
export function readGuestDashboardCursor(raw: string | null): GuestDashboardCursor {
  if (raw === null) return { version: 1, responses: null, requests: null, responsesDone: false, requestsDone: false };
  return dashboardSchema.parse(decode(raw));
}
export function readGuestListCursor(raw: string | null): Position | null {
  return raw === null ? null : positionSchema.parse(decode(raw));
}
export function encodeGuestCursor(cursor: GuestDashboardCursor | Position) {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}
export function guestCursorFilter(field: "createdAt" | "updatedAt", cursor: Position | null) {
  return cursor ? { $or: [
    { [field]: { $lt: new Date(cursor.at) } },
    { [field]: new Date(cursor.at), _id: { $lt: cursor.id } },
  ] } : {};
}
export function guestPagePosition(row: { _id: unknown; createdAt?: Date; updatedAt?: Date }, field: "createdAt" | "updatedAt"): Position {
  return positionSchema.parse({ at: row[field]?.toISOString(), id: String(row._id) });
}
