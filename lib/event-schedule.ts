import { dateStringInTimeZone, DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";

export type EventSchedule = {
  dateOfEvent: string;
  timeOfEvent: string;
  rsvpDeadline?: Date | string | null;
};

export type EventScheduleIssue = {
  field: "dateOfEvent" | "timeOfEvent" | "rsvpDeadline";
  message: string;
};

function deadlineTimestamp(value: EventSchedule["rsvpDeadline"]) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? Number.NaN : date.getTime();
}

function sameSchedule(previous: EventSchedule, current: EventSchedule) {
  return (
    previous.dateOfEvent === current.dateOfEvent &&
    previous.timeOfEvent === current.timeOfEvent &&
    deadlineTimestamp(previous.rsvpDeadline) === deadlineTimestamp(current.rsvpDeadline)
  );
}

export function eventDateIsInRange(
  value: string,
  min?: string,
  max?: string,
) {
  return Boolean(value) &&
    (!min || value >= min) &&
    (!max || value <= max);
}

export function validateEventSchedule(
  schedule: EventSchedule,
  options: {
    now?: Date;
    previous?: EventSchedule;
  } = {},
): EventScheduleIssue | null {
  const now = options.now ?? new Date();
  if (options.previous && sameSchedule(options.previous, schedule)) return null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(schedule.dateOfEvent)) {
    return { field: "dateOfEvent", message: "Informe uma data válida para o evento." };
  }
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(schedule.timeOfEvent)) {
    return { field: "timeOfEvent", message: "Informe um horário válido para o evento." };
  }

  const eventAt = parseEventDateTime(schedule.dateOfEvent, schedule.timeOfEvent);
  if (!eventAt) {
    return { field: "dateOfEvent", message: "Informe uma data válida para o evento." };
  }
  const today = dateStringInTimeZone(DEFAULT_TIME_ZONE, now);
  if (schedule.dateOfEvent < today) {
    return { field: "dateOfEvent", message: "O evento não pode ser agendado para uma data que já passou." };
  }
  if (eventAt.getTime() <= now.getTime()) {
    return { field: "timeOfEvent", message: "O horário do evento precisa ser posterior ao horário atual." };
  }

  const deadlineAt = deadlineTimestamp(schedule.rsvpDeadline);
  if (deadlineAt !== null && Number.isNaN(deadlineAt)) {
    return { field: "rsvpDeadline", message: "Informe um prazo de confirmação válido." };
  }
  if (deadlineAt !== null) {
    if (deadlineAt < now.getTime()) {
      return { field: "rsvpDeadline", message: "O prazo de confirmação não pode estar no passado." };
    }
    if (deadlineAt > eventAt.getTime()) {
      return { field: "rsvpDeadline", message: "O prazo de confirmação deve terminar até o início do evento." };
    }
  }

  return null;
}

export function localDateTimeValue(value: Date | string | null | undefined) {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("pt-BR", {
    timeZone: DEFAULT_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}
