import { formatEventDate } from "@/lib/date-format";
import type { InvitationDesign } from "@/lib/invitation-design";

const styles = {
  classic: "border-amber-300/70 bg-amber-50 text-amber-950",
  celebration: "border-rose-300/70 bg-rose-50 text-rose-950",
  garden: "border-emerald-300/70 bg-emerald-50 text-emerald-950",
};

export type InvitationAppearanceEvent = Pick<import("@/lib/event-management-types").EventCore,
  "eventName" | "dateOfEvent" | "timeOfEvent" | "addressOfEvent" | "city" | "state">;

export function InvitationAppearance({ design, event }: { design: InvitationDesign; event: InvitationAppearanceEvent }) {
  return <section className={`rounded-app-xl border px-5 py-7 text-center ${styles[design.template]}`}>
    <h2 className="font-heading text-3xl font-semibold tracking-tight">{event.eventName}</h2>
    {design.subtitle && <p className="mt-2 text-base font-medium">{design.subtitle}</p>}
    <div className="mt-5 space-y-3 text-sm leading-6">
      {design.blocks.map((block) => {
        if (block === "message") return design.message ? <p key={block} className="whitespace-pre-wrap break-words">{design.message}</p> : null;
        if (block === "schedule") return <p key={block}>{formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}</p>;
        return <p key={block}>{event.addressOfEvent}<br />{event.city} · {event.state}</p>;
      })}
    </div>
  </section>;
}
