"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { LayoutDashboard, UsersRound, CircleCheck, Gift, ChartNoAxesCombined, Mail, Send, FileText, Ticket, ScanLine, Settings, type LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import { organizerReturnHref } from "../domain/organizer-list-query";
import { eventVisibleNavigation } from "../domain/event-visible-navigation";
import styles from "./event-hub.module.css";

const icons: Record<string, LucideIcon> = { overview: LayoutDashboard, report: ChartNoAxesCombined, edit: Settings, guests: UsersRound, responses: CircleCheck, gifts: Gift, emailHistory: Mail, broadcast: Send, templates: FileText, sales: Ticket, participants: UsersRound, gate: ScanLine };

export type EventHubLink = { id: string; group: string; label: string; href: string };

export function EventHub({ eventId, eventName, archived, links, children }: {
  eventId: string;
  eventName: string;
  archived: boolean;
  links: EventHubLink[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const search = useSearchParams();
  const activeLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => { const node = activeLink.current; if (node && node.parentElement?.parentElement) { const list = node.parentElement.parentElement; list.scrollTo({ left: Math.max(0, node.offsetLeft - list.offsetLeft - 12), behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); } }, [pathname]);
  const returnHref = organizerReturnHref(search.get("retorno"));
  const destination = (href: string) => returnHref === "/organizador/eventos" ? href : `${href}?retorno=${encodeURIComponent(returnHref)}`;
  const selected = links.filter(link => pathname === link.href || pathname.startsWith(link.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  const base = `/organizador/eventos/${eventId}`;
  // The editor, printable list and invitation preview retain their own composition.
  if (["editar", "imprimir", "visualizar", "personalizar"].some(suffix => pathname === `${base}/${suffix}`)) {
    return children;
  }
  const menu = eventVisibleNavigation(links, selected?.id);
  return <div className={styles.context}>
    <section className={styles.header} data-event-hub aria-label="Contexto do evento">
      <Link className={styles.back} href={returnHref}>{returnHref === "/organizador/eventos" ? "Todos os eventos" : "Voltar à lista filtrada"}</Link>
      {pathname !== base && <div className={styles.titleRow}><p className={styles.title}>{eventName}</p>{archived && <span className={styles.archived}>Arquivado</span>}</div>}
    </section>
    <nav className={styles.desktopNav} aria-label="Seções do evento">
      <ul className={styles.links}>
        {menu.map(link => { const Icon = icons[link.id] ?? FileText; const current = selected?.id === link.id; return <li key={link.id}>
          <Link ref={current ? activeLink : undefined} href={destination(link.href)} className={styles.link} aria-current={current ? "page" : undefined}>
            <Icon aria-hidden="true" size={17} />{link.label}
          </Link>
        </li>; })}
      </ul>
    </nav>
    {children}
  </div>;
}
