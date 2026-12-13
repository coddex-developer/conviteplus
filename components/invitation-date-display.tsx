"use client";

import { useEffect, useState } from "react";
import { formatEventDate } from "@/lib/date-format";
import { DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import type { InvitationDesign } from "@/lib/invitation-design";
import type { InvitationAppearanceEvent } from "./invitation-appearance";

export function eventDateParts(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return {
      eyebrow: "DATA DO EVENTO",
      date: formatEventDate(value),
    };
  }

  const [, year, month, day] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const weekday = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    timeZone: "UTC",
  }).format(date);
  const monthName = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    timeZone: "UTC",
  }).format(date);

  return {
    eyebrow: `${weekday} • ${monthName}`,
    date: `${day} . ${month} . ${year}`,
  };
}

export function calendarLinks(event: InvitationAppearanceEvent) {
  if (!/^\d{2}:\d{2}$/.test(event.timeOfEvent)) return null;
  const start = parseEventDateTime(event.dateOfEvent, event.timeOfEvent);
  if (!start) return null;
  const stamp = start.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const end = new Date(start.getTime() + 60 * 60 * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const location = [event.addressOfEvent, event.city, event.state].filter(Boolean).join(", ");
  const google = new URLSearchParams({ action: "TEMPLATE", text: event.eventName, dates: stamp + "/" + end, location, ctz: DEFAULT_TIME_ZONE });
  const apple = new URLSearchParams({ title: event.eventName, date: event.dateOfEvent, time: event.timeOfEvent, location });
  return { google: "https://calendar.google.com/calendar/render?" + google, apple: "/api/calendar/event?" + apple };
}

function countdownTarget(date: string, time: string) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) return null;
  const target = parseEventDateTime(date, time)?.getTime();
  return target != null && Number.isFinite(target) ? target : null;
}

export function Countdown({ date, time, previewMode, label = "Falta pouco para celebrarmos" }: { date: string; time: string; previewMode: boolean; label?: string }) {
  const target = countdownTarget(date, time);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => { window.clearTimeout(first); window.clearInterval(timer); };
  }, []);
  if (target === null) return previewMode ? <p role="status" className="invite-countdown-label rounded-lg border border-current px-3 py-2">A data ou o horário informado é inválido. Confira os dados do evento.</p> : null;
  const seconds = now === null ? null : Math.max(0, Math.ceil((target - now) / 1000));
  if (seconds === 0) return previewMode ? <p role="status" className="invite-countdown-label rounded-lg border border-current px-3 py-2">A data e o horário informados já expiraram. Escolha uma data e um horário futuros.</p> : <p className="invite-countdown-label">Chegou o dia do evento!</p>;
  const units = [ ["Dias", seconds === null ? null : Math.floor(seconds / 86400)], ["Horas", seconds === null ? null : Math.floor(seconds / 3600) % 24], ["Min", seconds === null ? null : Math.floor(seconds / 60) % 60], ["Seg", seconds === null ? null : seconds % 60] ] as const;
  return <><p className="invite-countdown-label">{label}</p><div className="invite-countdown" aria-label="Tempo restante para o evento">{units.map(([label, value]) => <span key={label}><strong>{value === null ? "–" : String(value).padStart(2,"0")}</strong><small>{label}</small></span>)}</div></>;
}

export function InvitationDateDisplay({ mode, date, time, previewMode = false, compact = false, countdownLabel }: { mode: InvitationDesign["dateDisplay"]; date: string; time: string; previewMode?: boolean; compact?: boolean; countdownLabel?: string }) {
  const parts = eventDateParts(date);
  const valid = countdownTarget(date, time) !== null;
  const showDate = compact || mode === "date" || (mode === "both" && valid) || (!previewMode && !valid);
  return <div className="invitation-appearance__schedule">
    {showDate && <><p className="invitation-appearance__eyebrow">{parts.eyebrow}</p><p className="invitation-appearance__date">{parts.date}</p><p className="invitation-appearance__time">Às {time}</p></>}
    {!compact && mode !== "date" && <Countdown date={date} time={time} previewMode={previewMode} label={countdownLabel} />}
  </div>;
}

