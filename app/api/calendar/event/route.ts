import { withApiContract } from "@/shared/http/contract";
import { parseEventDateTime } from "@/lib/timezone";

function escapeCalendarText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

function stamp(value: Date) {
  return value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}

async function handleGET(request: Request) {
  const params = new URL(request.url).searchParams;
  const title = (params.get("title") ?? "").trim();
  const date = params.get("date") ?? "";
  const time = params.get("time") ?? "";
  const location = params.get("location") ?? "";
  if (!title || title.length > 200 || location.length > 1000 || !/^\d{2}:\d{2}$/.test(time)) {
    return new Response("Dados do evento inválidos.", { status: 400 });
  }
  const start = parseEventDateTime(date, time);
  if (!start) return new Response("Data do evento inválida.", { status: 400 });
  const end = new Date(start.getTime() + 60 * 60 * 1000);
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//ConvitePlus//Evento//PT-BR",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + crypto.randomUUID() + "@conviteplus",
    "DTSTAMP:" + stamp(new Date()),
    "DTSTART:" + stamp(start),
    "DTEND:" + stamp(end),
    "SUMMARY:" + escapeCalendarText(title),
    "LOCATION:" + escapeCalendarText(location),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="evento.ics"',
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export const GET = withApiContract({
  method: "GET",
  route: "/api/calendar/event",
  kind: "asset",
  body: { type: "none" },
  origin: "none",
  rate: "none",
  reason: "Bounded stateless or bundled public response; preserve availability without a database rate dependency.",
  response: "preserve",
  cache: "preserve"
}, handleGET);
