"use client";

import { useEffect, useState } from "react";
import { CalendarPlus, Gift, MapPin } from "lucide-react";
import { formatEventDate } from "@/lib/date-format";
import { DEFAULT_TIME_ZONE, parseEventDateTime } from "@/lib/timezone";
import { DialogTrigger } from "@/components/ui/dialog";
import {
  getInvitationTemplate,
  type InvitationDesign,
} from "@/lib/invitation-design";

export type InvitationAppearanceEvent = Pick<
  import("@/lib/event-management-types").EventCore,
  "eventName" | "dateOfEvent" | "timeOfEvent" | "addressOfEvent" | "city" | "state"
> & {
  image?: string;
  locationUrl?: string;
};

type InvitationFamily =
  | "editorial"
  | "botanical"
  | "celebration"
  | "black-gold"
  | "baby"
  | "reveal";

function familyForLayout(layout: ReturnType<typeof getInvitationTemplate>["layout"]): InvitationFamily {
  if (["bilhete", "diploma"].includes(layout)) return "black-gold";
  if (["festa", "varal", "disco", "polaroid", "cartaz"].includes(layout)) return "celebration";
  if (["lua", "nuvem", "janela", "livro"].includes(layout)) return "baby";
  if (["dueto", "envelope", "palpite"].includes(layout)) return "reveal";
  if (["curva", "arco", "moldura", "mesa"].includes(layout)) return "botanical";
  return "editorial";
}

function eventDateParts(value: string) {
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

function calendarLinks(event: InvitationAppearanceEvent) {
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

function InvitationTitle({ title }: { title: string }) {
  const pair = title.split(/\s+&\s+/);
  if (pair.length !== 2 || !pair[0] || !pair[1]) return <>{title}</>;
  return (
    <>
      <span>{pair[0]}</span>
      <span className="invitation-appearance__title-separator">&amp;</span>
      <span>{pair[1]}</span>
    </>
  );
}

export function InvitationAppearance({
  design,
  event,
  compact = false,
  showMapLink = true,
  showGiftAction = false,
}: {
  design: InvitationDesign;
  event: InvitationAppearanceEvent;
  compact?: boolean;
  showMapLink?: boolean;
  showGiftAction?: boolean;
}) {
  const template = getInvitationTemplate(design.template);
  const family = familyForLayout(template.layout);
  const image = event.image || template.photo;
  const [dimensions, setDimensions] = useState<{ source: string; ratio: number } | null>(null);
  useEffect(() => {
    let active = true;
    const picture = new window.Image();
    picture.onload = () => { if (active && picture.naturalHeight) setDimensions({ source: image, ratio: picture.naturalWidth / picture.naturalHeight }); };
    picture.src = image;
    return () => { active = false; picture.onload = null; };
  }, [image]);
  const ratio = dimensions?.source === image ? dimensions.ratio : null;
  const orientation = ratio == null ? "unknown" : ratio < 0.92 ? "vertical" : ratio > 1.08 ? "horizontal" : "square";
  const date = eventDateParts(event.dateOfEvent);
  const calendar = calendarLinks(event);
  const [appleDevice, setAppleDevice] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setAppleDevice(/iPhone|iPad|iPod|Macintosh/i.test(navigator.userAgent)), 0);
    return () => window.clearTimeout(timer);
  }, []);
  const ornament = design.ornament === "flowers"
    ? "/invite-assets/flores.webp"
    : design.ornament === "leaves"
      ? "/invite-assets/eucalipto.webp"
      : null;

  return (
    <article
      data-photo-orientation={orientation}
      data-invitation-family={family}
      data-invitation-layout={template.layout}
      className={`invitation-appearance ${compact ? "invitation-appearance--compact" : ""}`}
      style={{
        "--invitation-background": design.colors.background,
        "--invitation-card": design.colors.card,
        "--invitation-text": design.colors.text,
        "--invitation-accent": design.colors.button,
      } as React.CSSProperties}
    >
      <div className="invitation-appearance__art">
        <div
          aria-label={`Imagem do evento ${event.eventName}`}
          className="invitation-appearance__image"
          role="img"
          style={{
            backgroundImage: `linear-gradient(180deg, transparent 55%, rgba(20, 15, 14, 0.2)), url(${JSON.stringify(image)})`,
            backgroundPosition: `${design.photoPositionX}% ${design.photoPositionY}%`,
          }}
        />
        {ornament && !compact && (
          <>
            <span
              aria-hidden="true"
              className="invitation-appearance__ornament invitation-appearance__ornament--left"
              style={{ backgroundImage: `url(${JSON.stringify(ornament)})` }}
            />
            <span
              aria-hidden="true"
              className="invitation-appearance__ornament invitation-appearance__ornament--right"
              style={{ backgroundImage: `url(${JSON.stringify(ornament)})` }}
            />
          </>
        )}
      </div>

      <div className="invitation-appearance__paper">
        <p className="invitation-appearance__eyebrow">
          {design.subtitle || (compact ? "CONVITE ESPECIAL" : "VOCÊ ESTÁ CONVIDADO")}
        </p>

        <h2 className="invitation-appearance__title">
          <InvitationTitle title={event.eventName} />
        </h2>

        {design.blocks.includes("message") && design.message && (
          <p className="invitation-appearance__message">{design.message}</p>
        )}

        {!compact && <span aria-hidden="true" className="invitation-appearance__rule" />}

        {design.blocks.includes("schedule") && (
          <div className="invitation-appearance__schedule">
            <p className="invitation-appearance__eyebrow">{date.eyebrow}</p>
            <p className="invitation-appearance__date">{date.date}</p>
            <p className="invitation-appearance__time">Às {event.timeOfEvent}</p>
          </div>
        )}

        {design.blocks.includes("venue") && (
          <div className="invitation-appearance__venue">
            <p className="invitation-appearance__venue-name">{event.addressOfEvent}</p>
            <p>{event.city}, {event.state}</p>
          </div>
        )}

        {!compact && design.attentionMessage && (
          <p className="invitation-appearance__attention">{design.attentionMessage}</p>
        )}

        {!compact && (
          <nav aria-label="Ações do convite" className="invitation-appearance__actions">
            {showMapLink && event.locationUrl && (
              <a href={event.locationUrl} rel="noopener noreferrer" target="_blank">
                <MapPin aria-hidden="true" />
                <span>Localização</span>
              </a>
            )}
            {design.giftsEnabled && showGiftAction && (
              <DialogTrigger type="button" className="invitation-gift-action">
                <Gift aria-hidden="true" />
                <span>Presentes</span>
              </DialogTrigger>
            )}
            {calendar && (
              <a href={appleDevice ? calendar.apple : calendar.google} target={appleDevice ? undefined : "_blank"} rel={appleDevice ? undefined : "noopener noreferrer"}>
                <CalendarPlus aria-hidden="true" />
                <span>Salvar no calendário</span>
              </a>
            )}
          </nav>
        )}
      </div>
    </article>
  );
}
