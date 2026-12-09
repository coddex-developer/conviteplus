"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft, ChartNoAxesCombined, ChevronLeft, ChevronRight, ExternalLink,
  Gift, LayoutDashboard, ListChecks, Mail, Megaphone, MessageSquare, Pencil,
  Printer, ScanLine, Ticket, UserRoundCheck, Users, type LucideIcon,
} from "lucide-react";
import { organizerReturnHref } from "../domain/organizer-list-query";
import styles from "./event-hub.module.css";

export type EventHubLink = { id: string; group: string; label: string; href: string };

const icons: Record<string, LucideIcon> = {
  overview: LayoutDashboard, report: ChartNoAxesCombined, edit: Pencil,
  preview: ExternalLink, guests: Users, responses: ListChecks, gifts: Gift,
  print: Printer, emailHistory: Mail, broadcast: Megaphone, templates: MessageSquare,
  sales: Ticket, participants: UserRoundCheck, gate: ScanLine,
};

export function EventHub({ eventId, eventName, archived, links, children }: {
  eventId: string;
  eventName: string;
  archived: boolean;
  links: EventHubLink[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const returnHref = organizerReturnHref(search.get("retorno"));
  const destination = (href: string) => !href.startsWith("/organizador/eventos/") || returnHref === "/organizador/eventos" ? href : `${href}?retorno=${encodeURIComponent(returnHref)}`;
  const selected = links.filter(link => pathname === link.href || pathname.startsWith(link.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  const base = `/organizador/eventos/${eventId}`;
  const standalone = ["editar", "imprimir", "personalizar"].some(suffix => pathname === `${base}/${suffix}`);
  const contextRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: false, end: false });

  useEffect(() => {
    if (standalone) return;
    const context = contextRef.current, scroller = scrollRef.current;
    if (!context || !scroller) return;
    const topbar = context.closest("[data-dashboard-column]")?.querySelector<HTMLElement>("[data-shell-topbar]");
    const sync = () => {
      if (topbar) context.style.setProperty("--event-topbar-height", `${topbar.getBoundingClientRect().height}px`);
      const start = scroller.scrollLeft > 1;
      const end = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
      setEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });
    };
    const observer = new ResizeObserver(sync);
    observer.observe(scroller);
    if (scroller.firstElementChild) observer.observe(scroller.firstElementChild);
    if (topbar) observer.observe(topbar);
    scroller.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => { observer.disconnect(); scroller.removeEventListener("scroll", sync); };
  }, [standalone]);

  useEffect(() => {
    if (standalone) return;
    const scroller = scrollRef.current;
    const active = scroller?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!scroller || !active) return;
    const bounds = scroller.getBoundingClientRect(), item = active.getBoundingClientRect();
    const center = scroller.scrollLeft + item.left - bounds.left + item.width / 2 - bounds.width / 2;
    // Scroll only the navigation, never the document or the sticky header.
    scroller.scrollTo({ left: center, behavior: "auto" });
  }, [selected?.id, standalone, pathname]);

  function scrollByPage(direction: -1 | 1) {
    const scroller = scrollRef.current;
    if (!scroller) return;
    scroller.scrollBy({ left: direction * Math.max(100, scroller.clientWidth * .75), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  // The editor and printable list retain their own composition.
  if (standalone) return children;

  return <div ref={contextRef} className={styles.context} data-event-hub>
    <nav className={styles.navigation} aria-label="Seções do evento" data-event-section-nav>
      <div className={styles.track} data-overflow-start={edges.start} data-overflow-end={edges.end}>
        <div ref={scrollRef} className={styles.scroller} data-event-section-scroll>
          <ul className={styles.links}>
            {links.map(link => {
              const Icon = icons[link.id] ?? LayoutDashboard;
              return <li key={link.id}>
                <Link href={destination(link.href)} className={styles.link} aria-current={selected?.id === link.id ? "page" : undefined}>
                  <Icon aria-hidden="true" className={styles.icon} />
                  <span>{link.label}</span>
                </Link>
              </li>;
            })}
          </ul>
        </div>
        <button type="button" className={`${styles.arrow} ${styles.previous}`} aria-label="Rolar seções para a esquerda" disabled={!edges.start} onClick={() => scrollByPage(-1)}><ChevronLeft aria-hidden="true" size={18} /></button>
        <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label="Rolar seções para a direita" disabled={!edges.end} onClick={() => scrollByPage(1)}><ChevronRight aria-hidden="true" size={18} /></button>
      </div>
    </nav>
    <section className={styles.header} aria-label="Contexto do evento">
      <Link className={styles.back} href={returnHref}><ArrowLeft aria-hidden="true" size={16} />{returnHref === "/organizador/eventos" ? "Todos os eventos" : "Voltar à lista filtrada"}</Link>
      <div className={styles.titleRow}>
        <p className={styles.title}>{eventName}</p>
        {archived && <span className={styles.archived}>Arquivado</span>}
      </div>
    </section>
    {children}
  </div>;
}
