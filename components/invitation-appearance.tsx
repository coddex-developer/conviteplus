import { CalendarDays, Clock3, MapPin } from "lucide-react";
import { formatEventDate } from "@/lib/date-format";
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

function foregroundForButton(color: string) {
  const [red, green, blue] = [1, 3, 5].map((offset) =>
    parseInt(color.slice(offset, offset + 2), 16) / 255,
  ).map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return red * 0.2126 + green * 0.7152 + blue * 0.0722 > 0.179
    ? "#101010"
    : "#ffffff";
}

export function InvitationAppearance({
  design,
  event,
  compact = false,
  showMapLink = true,
}: {
  design: InvitationDesign;
  event: InvitationAppearanceEvent;
  compact?: boolean;
  showMapLink?: boolean;
}) {
  const template = getInvitationTemplate(design.template);
  const image = event.image || template.photo;
  const ornament = design.ornament === "flowers"
    ? "/invite-assets/flores.webp"
    : design.ornament === "leaves"
      ? "/invite-assets/eucalipto.webp"
      : null;
  const horizontal = ["margem", "livro", "mesa", "agenda", "cartaz"].includes(template.layout);
  const centered = ["curva", "arco", "moldura", "nuvem", "janela", "envelope"].includes(template.layout);
  const editorial = ["bilhete", "disco", "polaroid", "dueto", "palpite", "diploma"].includes(template.layout);
  const imageRadius = design.curvedCover
    ? template.coverShape === "arch"
      ? "999px 999px 1.5rem 1.5rem"
      : "1.5rem 1.5rem 48% 48%"
    : "1.5rem";

  return (
    <section
      className={`invitation-appearance relative isolate overflow-hidden rounded-[1.75rem] border shadow-xl shadow-black/5 ${compact ? "min-h-52 p-3" : "p-3 sm:p-4"}`}
      style={{
        backgroundColor: design.colors.background,
        borderColor: `${design.colors.text}26`,
        color: design.colors.text,
      }}
    >
      <div
        className={`relative overflow-hidden border ${horizontal && !compact ? "grid sm:grid-cols-[0.95fr_1.05fr]" : ""}`}
        style={{
          backgroundColor: design.colors.card,
          borderColor: `${design.colors.text}20`,
          borderRadius: template.layout === "moldura" ? "0.75rem" : "1.4rem",
          minHeight: compact ? 195 : undefined,
        }}
      >
        {ornament && (
          <>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -left-8 -top-7 z-0 size-32 rotate-[-20deg] bg-contain bg-no-repeat opacity-90 sm:size-44"
              style={{ backgroundImage: `url("${ornament}")` }}
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-7 -right-8 z-0 size-32 rotate-[160deg] bg-contain bg-no-repeat opacity-90 sm:size-44"
              style={{ backgroundImage: `url("${ornament}")` }}
            />
          </>
        )}

        <div
          className={`relative z-[1] overflow-hidden ${horizontal && !compact ? "min-h-80" : compact ? "h-28" : "h-64 sm:h-80"}`}
          style={{
            width: horizontal ? "100%" : `${design.photoWidth}%`,
            marginInline: "auto",
            borderRadius: imageRadius,
          }}
        >
          <div
            aria-label={`Foto do evento ${event.eventName}`}
            className="absolute inset-0 bg-cover"
            role="img"
            style={{
              backgroundImage: `url("${image}")`,
              backgroundPosition: `${design.photoPositionX}% ${design.photoPositionY}%`,
            }}
          />
          {["festa", "disco", "cartaz", "bilhete"].includes(template.layout) && (
            <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
          )}
        </div>

        <div
          className={`relative z-[1] ${compact ? "px-2 pb-3 pt-3 text-center" : "px-6 py-8 text-center sm:px-10 sm:py-10"} ${editorial ? "font-serif" : ""} ${centered ? "mx-auto max-w-2xl" : ""}`}
        >
          {design.subtitle && (
            <p className={`${compact ? "text-[8px]" : "text-[11px]"} font-semibold uppercase tracking-[0.23em]`}>
              {design.subtitle}
            </p>
          )}
          <h2
            className={`break-words font-heading font-semibold leading-[0.98] tracking-[-0.04em] ${compact ? "mt-1 text-2xl" : "mt-3 text-4xl sm:text-6xl"}`}
            style={template.layout === "agenda" ? { fontFamily: "Arial, sans-serif", fontWeight: 700 } : undefined}
          >
            {event.eventName}
          </h2>

          {template.layout === "curva" && (
            <span aria-hidden="true" className="mx-auto mt-5 block h-px w-14" style={{ backgroundColor: design.colors.text, opacity: 0.4 }} />
          )}

          {design.blocks.includes("message") && design.message && (
            <p className={`mx-auto max-w-lg whitespace-pre-wrap break-words ${compact ? "mt-2 text-[9px] leading-4" : "mt-5 text-sm leading-6 sm:text-base"}`}>
              {design.message}
            </p>
          )}

          <div className={`mx-auto grid max-w-xl ${compact ? "mt-2 gap-1 text-[8px]" : "mt-6 grid-cols-2 gap-3 text-sm sm:text-base"}`}>
            {design.blocks.includes("schedule") && (
              <>
                <p className="flex items-center justify-center gap-2">
                  {!compact && <CalendarDays aria-hidden="true" className="size-4 shrink-0" />}
                  {formatEventDate(event.dateOfEvent)}
                </p>
                <p className="flex items-center justify-center gap-2">
                  {!compact && <Clock3 aria-hidden="true" className="size-4 shrink-0" />}
                  {event.timeOfEvent}
                </p>
              </>
            )}
          </div>

          {design.blocks.includes("venue") && (
            <div className={`${compact ? "mt-1 text-[8px]" : "mt-5 text-sm sm:text-base"}`}>
              <p className="flex items-center justify-center gap-2 font-semibold">
                {!compact && <MapPin aria-hidden="true" className="size-4 shrink-0" />}
                {event.addressOfEvent}
              </p>
              <p className={compact ? "opacity-75" : "mt-1 opacity-75"}>
                {event.city} · {event.state}
              </p>
              {!compact && showMapLink && event.locationUrl && (
                <a
                  className="mt-2 inline-flex min-h-11 items-center justify-center rounded-full border px-4 text-xs font-semibold transition hover:opacity-80"
                  href={event.locationUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                  style={{
                    backgroundColor: `${design.colors.button}10`,
                    borderColor: `${design.colors.button}45`,
                    color: design.colors.button,
                  }}
                >
                  Como chegar
                </a>
              )}
            </div>
          )}

          {!compact && design.attentionMessage && (
            <p className="mx-auto mt-5 max-w-lg rounded-xl border px-4 py-3 text-sm leading-5"
              style={{ backgroundColor: `${design.colors.button}0d`, borderColor: `${design.colors.button}33` }}>
              {design.attentionMessage}
            </p>
          )}

          {!compact && (
            <div
              aria-hidden="true"
              className="mx-auto mt-8 h-px w-16 opacity-40"
              style={{ backgroundColor: foregroundForButton(design.colors.button) === "#ffffff" ? design.colors.button : design.colors.text }}
            />
          )}
        </div>
      </div>
    </section>
  );
}
