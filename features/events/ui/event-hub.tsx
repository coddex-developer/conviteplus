"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { ArrowLeft, House, UsersRound, CircleCheck, Gift, ChartNoAxesCombined, Mail, Send, FileText, Ticket, ScanLine, Settings, type LucideIcon } from "lucide-react";
import { organizerReturnHref } from "../domain/organizer-list-query";
import { eventVisibleNavigation } from "../domain/event-visible-navigation";
import styles from "./event-hub.module.css";

const icons: Record<string, LucideIcon> = { overview: House, report: ChartNoAxesCombined, edit: Settings, guests: UsersRound, responses: CircleCheck, gifts: Gift, emailHistory: Mail, broadcast: Send, templates: FileText, sales: Ticket, participants: UsersRound, gate: ScanLine };
const shortLabels: Record<string,string> = {responses:"Pedidos",emailHistory:"E-mails",broadcast:"Avisos",templates:"Modelos",edit:"Editar"};
export type EventHubLink = { id: string; group: string; label: string; href: string };
const OverviewNavigationContext = createContext<ReactNode>(null);
export function EventOverviewNavigation() { return useContext(OverviewNavigationContext); }

function EventSectionNavigation({menu,selectedId,returnHref}: {menu: EventHubLink[]; selectedId?: string; returnHref:string}) {
  const active = useRef<HTMLAnchorElement>(null);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const node=active.current, scroller=list.current;
    if (!node || !scroller) return;
    const n=node.getBoundingClientRect(), s=scroller.getBoundingClientRect();
    if(n.left<s.left || n.right>s.right) scroller.scrollTo({left:Math.max(0,scroller.scrollLeft+n.left-s.left-8),behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
  },[selectedId]);
  return <nav className={styles.desktopNav} aria-label="Seções do evento" data-event-section-nav>
    <ul ref={list} className={styles.links}>
      {menu.map(link=>{const Icon=icons[link.id]??FileText; const current=selectedId===link.id;
        const href=returnHref==="/organizador/eventos"?link.href:`${link.href}?retorno=${encodeURIComponent(returnHref)}`;
        return <li key={link.id}><Link ref={current?active:undefined} href={href} className={styles.link} aria-current={current?"page":undefined} aria-label={link.label}><Icon aria-hidden="true" size={17}/><span className={styles.fullLabel}>{link.label}</span><span className={styles.shortLabel} aria-hidden="true">{shortLabels[link.id]??link.label}</span></Link></li>;
      })}
    </ul>
  </nav>;
}

export function EventHub({eventId,eventName,archived,ticket=false,links,children}: {
  eventId:string; eventName:string; archived:boolean; ticket?:boolean; links:EventHubLink[]; children:ReactNode;
}) {
  const pathname=usePathname(), search=useSearchParams();
  const returnHref=organizerReturnHref(search.get("retorno"));
  const selected=links.filter(link=>pathname===link.href||pathname.startsWith(link.href+"/")).sort((a,b)=>b.href.length-a.href.length)[0];
  const base=`/organizador/eventos/${eventId}`;
  if (["editar","imprimir","visualizar","personalizar"].some(suffix=>pathname===`${base}/${suffix}`)) return children;
  const menu=eventVisibleNavigation(links,selected?.id);
  const nav=<EventSectionNavigation menu={menu} selectedId={selected?.id} returnHref={returnHref}/>;
  const inlineOverview=!ticket&&pathname===base;
  return <OverviewNavigationContext.Provider value={inlineOverview?nav:null}>
    <div className={styles.context}>
      <section className={styles.header} data-event-hub aria-label="Contexto do evento">
        <Link className={styles.back} href={returnHref}><ArrowLeft aria-hidden="true" size={17}/>{returnHref==="/organizador/eventos"?"Meus eventos":"Voltar à lista filtrada"}</Link>
        {pathname===base&&<span className={styles.breadcrumbName}>{eventName}</span>}
        {pathname!==base&&<div className={styles.titleRow}><p className={styles.title}>{eventName}</p>{archived&&<span className={styles.archived}>Arquivado</span>}</div>}
      </section>
      {!inlineOverview&&nav}
      {children}
    </div>
  </OverviewNavigationContext.Provider>;
}
