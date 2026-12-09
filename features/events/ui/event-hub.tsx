"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { ControlSelect } from "@/components/ui/controls";
import { organizerReturnHref } from "../domain/organizer-list-query";
import styles from "./event-hub.module.css";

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
  const router = useRouter();
  const returnHref = organizerReturnHref(search.get("retorno"));
  const destination = (href: string) => !href.startsWith("/organizador/eventos/") || returnHref === "/organizador/eventos" ? href : `${href}?retorno=${encodeURIComponent(returnHref)}`;
  const selected = links.filter(link => pathname === link.href || pathname.startsWith(link.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
  const base = `/organizador/eventos/${eventId}`;
  // The editor and printable list retain their own composition.
  if (["editar", "imprimir", "personalizar"].some(suffix => pathname === `${base}/${suffix}`)) {
    return children;
  }
  return <div className={styles.context}>
    <section className={styles.header} data-event-hub aria-label="Contexto do evento">
      <Link className={styles.back} href={returnHref}>{returnHref === "/organizador/eventos" ? "Todos os eventos" : "Voltar à lista filtrada"}</Link>
      <div className={styles.titleRow}>
        <p className={styles.title}>{eventName}</p>
        {archived && <span className={styles.archived}>Arquivado</span>}
      </div>
      <label className={styles.mobileNav}>Seção do evento<ControlSelect value={selected?.id ?? "overview"} onChange={event => { const link = links.find(item => item.id === event.target.value); if (link) router.push(destination(link.href)); }}>{links.map(link => <option key={link.id} value={link.id}>{link.label}</option>)}</ControlSelect></label>
      <nav className={styles.desktopNav} aria-label="Seções do evento">
        <ul className={styles.links}>
          {links.map(link => <li key={link.id}>
            <Link href={destination(link.href)} className={styles.link} aria-current={selected?.id === link.id ? "page" : undefined}>
              {link.label}
            </Link>
          </li>)}
        </ul>
      </nav>
    </section>
    {children}
  </div>;
}
