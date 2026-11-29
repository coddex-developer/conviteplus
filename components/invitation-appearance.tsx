import { formatEventDate } from "@/lib/date-format";
import type { InvitationDesign } from "@/lib/invitation-design";

const styles = {
  classic: "border-amber-300/70 bg-gradient-to-br from-amber-50 via-orange-50 to-stone-100 text-amber-950",
  celebration: "border-fuchsia-300/70 bg-gradient-to-br from-fuchsia-100 via-rose-50 to-amber-50 text-fuchsia-950",
  garden: "border-emerald-300/70 bg-gradient-to-br from-emerald-100 via-lime-50 to-emerald-50 text-emerald-950",
};

export type InvitationAppearanceEvent = Pick<import("@/lib/event-management-types").EventCore,
  "eventName" | "dateOfEvent" | "timeOfEvent" | "addressOfEvent" | "city" | "state">;

export function InvitationAppearance({ design, event }: { design: InvitationDesign; event: InvitationAppearanceEvent }) {
  return <section className={`rounded-[1.75rem] border p-3 text-center ${styles[design.accent ?? design.template]}`}>
    <div className="rounded-[1.25rem] border border-current/20 px-5 py-10 sm:py-14">
      {design.subtitle && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.16em]">{design.subtitle}</p>}
      <h2 className="break-words font-heading text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">{event.eventName}</h2>
      <div aria-hidden="true" className="mx-auto mt-6 h-px w-10 bg-current opacity-40" />
      <div className="mx-auto mt-6 max-w-sm space-y-4 text-sm leading-6">
      {design.blocks.map((block) => {
        if (block === "message") return design.message ? <p key={block} className="whitespace-pre-wrap break-words">{design.message}</p> : null;
        if (block === "schedule") return <p key={block}>{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</p>;
        return <p key={block}>{event.addressOfEvent}<br />{event.city} · {event.state}</p>;
      })}
      </div>
    </div>
  </section>;
}
