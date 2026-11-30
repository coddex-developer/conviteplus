export const DEFAULT_TIME_ZONE = "America/Sao_Paulo";

function getTimeZoneOffsetMs(utcMs: number, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = formatter.formatToParts(new Date(utcMs));
  const values: Record<string, number> = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = Number(part.value);
  }
  const asUtc = Date.UTC(
    values.year,
    values.month - 1,
    values.day,
    values.hour % 24,
    values.minute,
    values.second,
  );
  return asUtc - utcMs;
}

export function nowInTimeZone(timeZone: string = DEFAULT_TIME_ZONE) {
  const now = Date.now();
  const offset = getTimeZoneOffsetMs(now, timeZone);
  return new Date(now + offset);
}

export function dateStringInTimeZone(
  timeZone: string = DEFAULT_TIME_ZONE,
  value: Date = new Date(),
) {
  const offset = getTimeZoneOffsetMs(value.getTime(), timeZone);
  const local = new Date(value.getTime() + offset);
  const year = local.getUTCFullYear();
  const month = String(local.getUTCMonth() + 1).padStart(2, "0");
  const day = String(local.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseEventDateTime(
  dateOfEvent: string,
  timeOfEvent: string,
  timeZone: string = DEFAULT_TIME_ZONE,
): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfEvent);
  if (!match) return null;
  const [, year, month, day] = match.map(Number);
  const [hour = 0, minute = 0] = (timeOfEvent || "")
    .split(":")
    .map((value) => Number(value) || 0);

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > new Date(Date.UTC(year, month, 0)).getUTCDate() ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return null;
  }

  const naiveUtc = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset = getTimeZoneOffsetMs(naiveUtc, timeZone);
  return new Date(naiveUtc - offset);
}

export function formatEventTime(timeOfEvent: string) {
  const [hour = 0, minute = 0] = (timeOfEvent || "")
    .split(":")
    .map((value) => Number(value) || 0);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function formatDateTimeInTimeZone(
  value: Date | string | number,
  timeZone: string = DEFAULT_TIME_ZONE,
) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
