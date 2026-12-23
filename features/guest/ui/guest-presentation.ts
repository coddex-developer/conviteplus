import { parseEventDateTime } from "@/lib/timezone";
type DatedEvent = { dateOfEvent?: string; timeOfEvent?: string };
type Response = { _id: string; status: string; event: DatedEvent & { eventName: string; rsvpDeadline?: string | null; deadlinePassed?: boolean; allowRsvpChanges?: boolean } };
export const guestEventFilters = ["all", "upcoming", "pending", "confirmed", "past"] as const;
export type GuestEventFilter = typeof guestEventFilters[number];
export function guestEventFilter(value: string | null): GuestEventFilter {
  return guestEventFilters.includes(value as GuestEventFilter) ? value as GuestEventFilter : "all";
}
/** Event scheduling is expressed in the product's São Paulo civil time. */
export function guestEventTime(event: DatedEvent): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(event.dateOfEvent ?? "")) return Number.POSITIVE_INFINITY;
  const time = /^\d{2}:\d{2}$/.test(event.timeOfEvent ?? "") ? event.timeOfEvent : "23:59";
  return parseEventDateTime(event.dateOfEvent!, time!)?.getTime() ?? Number.POSITIVE_INFINITY;
}
export function needsGuestResponse(row: Response, now: number): boolean {
  return (row.status === "pending" || (row.status === "maybe" && row.event.allowRsvpChanges !== false)) && !row.event.deadlinePassed &&
    (!row.event.rsvpDeadline || Date.parse(row.event.rsvpDeadline) > now) && guestEventTime(row.event) >= now;
}
export function sortGuestEvents<T extends Response>(rows: T[], now: number): T[] {
  return [...rows].sort((a, b) => {
    const first = guestEventTime(a.event), second = guestEventTime(b.event);
    const firstPast = first < now, secondPast = second < now;
    if (firstPast !== secondPast) return firstPast ? 1 : -1;
    const difference = firstPast ? second - first : first - second;
    return Number.isNaN(difference) || difference === 0 ? a._id.localeCompare(b._id) : difference;
  });
}
export function activeGuestInvitation(row: Response, now: number) {
  return !row.event.deadlinePassed && (!row.event.rsvpDeadline || Date.parse(row.event.rsvpDeadline) > now)
    && guestEventTime(row.event) >= now;
}
export function guestEventMatches(row: Response, filter: GuestEventFilter, now: number): boolean {
  return filter === "all" || filter === "pending" && needsGuestResponse(row, now) ||
    filter === "confirmed" && row.status === "confirmed" ||
    filter === "upcoming" && activeGuestInvitation(row, now) || filter === "past" && !activeGuestInvitation(row, now);
}
export function guestFilterHref(path: string, query: string, status: GuestEventFilter): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set("q", query.trim().slice(0, 100));
  if (status !== "all") params.set("status", status);
  return path + (params.size ? "?" + params.toString() : "");
}
export function guestFilterDate(value: string | null): string {
  return value && parseEventDateTime(value, "12:00") ? value : "";
}
export function guestListHref(query: string, status: GuestEventFilter, filters: URLSearchParams) {
  const base = guestFilterHref("/convidado/convites", query, status);
  const params = new URLSearchParams(base.split("?")[1]);
  for (const key of ["from", "until"]) {
    const date = guestFilterDate(filters.get(key));
    if (date) params.set(key, date);
  }
  const period = filters.get("period");
  if (period === "past" || period === "upcoming") params.set("period", period);
  const city = filters.get("city")?.trim().slice(0, 80);
  if (city) params.set("city", city);
  if (filters.get("order") === "name") params.set("order", "name");
  const answer = filters.get("answer");
  if (answer === "maybe" || answer === "declined") params.set("answer", answer);
  return "/convidado/convites" + (params.size ? "?" + params : "");
}
export function guestListReturnTo(value: unknown): string {
  if (typeof value !== "string" || value.length > 2400 || !value.startsWith("/convidado/convites")) return "/convidado/convites";
  try {
    const url = new URL(value, "https://return.invalid");
    return url.origin === "https://return.invalid" && url.pathname === "/convidado/convites"
      ? guestListHref(url.searchParams.get("q") ?? "", guestEventFilter(url.searchParams.get("status")), url.searchParams) : "/convidado/convites";
  } catch { return "/convidado/convites"; }
}
export function ticketCatalogReturnTo(value: unknown): string {
  if (typeof value !== "string" || value.length > 800 || !value.startsWith("/ingressos")) return "/ingressos";
  try {
    const url = new URL(value, "https://return.invalid");
    if (url.origin !== "https://return.invalid" || url.pathname !== "/ingressos") return "/ingressos";
    const params = new URLSearchParams();
    for (const key of ["q", "city", "category"]) { const item = url.searchParams.get(key)?.trim().slice(0, 80); if (item) params.set(key, item); }
    const date = url.searchParams.get("date"); if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) params.set("date", date);
    return "/ingressos" + (params.size ? "?" + params.toString() : "");
  } catch { return "/ingressos"; }
}
export function groupWalletTickets<T extends { eventId: string; eventDate?: string; eventTime?: string; id: string; usable: boolean }>(tickets: T[], now: number) {
  const groups = new Map<string, { eventId: string; date: number; tickets: T[] }>();
  for (const ticket of tickets) {
    const group = groups.get(ticket.eventId) ?? { eventId: ticket.eventId, date: guestEventTime({ dateOfEvent: ticket.eventDate, timeOfEvent: ticket.eventTime }), tickets: [] };
    group.tickets.push(ticket); groups.set(ticket.eventId, group);
  }
  return [...groups.values()].sort((a, b) => {
    const firstPast = a.date < now, secondPast = b.date < now;
    if (firstPast !== secondPast) return firstPast ? 1 : -1;
    const difference = firstPast ? b.date - a.date : a.date - b.date;
    return Number.isNaN(difference) || difference === 0 ? a.eventId.localeCompare(b.eventId) : difference;
  }).map(group => ({ ...group, tickets: [...group.tickets].sort((a, b) => Number(b.usable) - Number(a.usable) || a.id.localeCompare(b.id)) }));
}
