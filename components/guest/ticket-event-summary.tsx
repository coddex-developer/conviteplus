import type {ReactNode} from "react";
import {RichTextRenderer} from "@/components/ui/rich-text/rich-text-renderer";
import { CalendarDays, MapPin } from "lucide-react";
export type TicketEventSummaryData = { eventName: string; dateOfEvent: string; timeOfEvent: string; addressOfEvent: string; city: string; state: string; image: string; description: string; descriptionRich?:unknown; organizerDisplayName: string; publicRules: string; publicRulesRich?:unknown; category?:string; ageRating?:string; endsAt?:string|null; locationUrl?:string };
const endFormat = new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short",timeZone:"America/Sao_Paulo"});
export default function TicketEventSummary({ event, preview = false, descriptionContent, rulesContent }: { event: TicketEventSummaryData; preview?: boolean; descriptionContent?:ReactNode;rulesContent?:ReactNode }) {
  const image=event.image && event.image!=="/images/logo.png"?event.image:"";
  const maps=event.locationUrl || "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent([event.addressOfEvent,event.city,event.state].join(", "));
  return <section className="min-w-0 space-y-5">
    {preview&&<p className="text-xs font-semibold uppercase text-app-ink-muted">Prévia da página de vendas · sem compra</p>}
    {image&&<div className="relative isolate aspect-[16/9] overflow-hidden rounded-2xl bg-app-surface-muted"><img aria-hidden="true" alt="" src={image} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" referrerPolicy="no-referrer"/><img alt={"Divulgação de "+event.eventName} src={image} className="relative h-full w-full object-contain" referrerPolicy="no-referrer"/></div>}
    <div className="space-y-3">
      {(event.category||event.ageRating)&&<p className="text-sm font-semibold text-app-ink-muted">{[event.category,event.ageRating].filter(Boolean).join(" · ")}</p>}
      <h1 className="break-words font-heading text-3xl font-bold sm:text-4xl">{event.eventName}</h1>
      <div className="flex items-start gap-2"><CalendarDays className="mt-0.5 size-5 shrink-0 text-app-ink-muted"/><div>{event.dateOfEvent.split("-").reverse().join("/")} às {event.timeOfEvent}{event.endsAt&&Number.isFinite(Date.parse(event.endsAt))&&" até "+endFormat.format(new Date(event.endsAt))}<p className="text-xs text-app-ink-muted">Horário de Brasília</p></div></div>
      <div className="flex items-start gap-2"><MapPin className="mt-0.5 size-5 shrink-0 text-app-ink-muted"/><div className="break-words">{event.addressOfEvent}<p>{event.city} · {event.state}</p><a href={maps} target="_blank" rel="noopener noreferrer" className="text-sm font-semibold text-app-brand-ink">Ver no mapa</a></div></div>
    </div>
    {(event.description||Boolean(event.descriptionRich))&&<div className="space-y-2"><h2 className="font-semibold">Sobre o evento</h2>{descriptionContent??<RichTextRenderer value={event.descriptionRich} fallback={event.description} className="text-sm sm:text-base"/>}</div>}
    {event.organizerDisplayName&&<p className="border-t border-app-line pt-4 text-sm">Organização: <strong>{event.organizerDisplayName}</strong></p>}
    {(event.publicRules||Boolean(event.publicRulesRich))&&<div className="space-y-2"><h2 className="font-semibold">Informações e regras</h2>{rulesContent??<RichTextRenderer value={event.publicRulesRich} fallback={event.publicRules} className="text-sm"/>}</div>}
  </section>;
}
