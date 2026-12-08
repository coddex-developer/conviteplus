import type { ReactNode } from "react";
import { normalizeTicketAppearance, type TicketAppearance } from "@/lib/ticketing/creation-rules";

const styles: Record<TicketAppearance, {header:string; title:string}> = {
  classic: {header:"bg-app-brand-soft text-app-brand-ink",title:"Clássico"},
  night: {header:"bg-slate-900 text-white",title:"Noite"},
  festival: {header:"bg-gradient-to-br from-violet-800 to-fuchsia-700 text-white",title:"Festival"},
};
export const ticketAppearanceLabels = { classic:"Clássico", night:"Noite", festival:"Festival" } as const;
export default function TicketPass({ appearance, title, subtitle, status, children }: {
  appearance?: unknown; title:string; subtitle?:string; status?:string; children?:ReactNode;
}) {
  const style=styles[normalizeTicketAppearance(appearance)];
  return <article className="min-w-0 overflow-hidden rounded-2xl border border-app-line bg-app-surface text-app-ink shadow-app-sm">
    <div className={"space-y-2 p-4 sm:p-5 "+style.header}>
      <p className="text-xs font-semibold uppercase tracking-wider">ConvitePlus · Ingresso</p>
      <h2 className="break-words font-heading text-lg font-bold">{title}</h2>
      {subtitle && <p className="break-words text-sm">{subtitle}</p>}
      {status && <p className="text-sm font-semibold">{status}</p>}
    </div>
    <div className="relative border-t-2 border-dashed border-app-line p-4 sm:p-5">{children}</div>
  </article>;
}
