"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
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
  const base = `/organizador/eventos/${eventId}`;
  // The editor, printable list and invitation preview retain their own composition.
  if (["editar", "imprimir", "visualizar", "personalizar"].some(suffix => pathname === `${base}/${suffix}`)) {
    return children;
  }
  return <div className={styles.context}>
    <section className={styles.header} data-event-hub aria-label="Contexto do evento">
      <Link className={styles.back} href="/organizador/eventos">Todos os eventos</Link>
      <div className={styles.titleRow}>
        <p className={styles.title}>{eventName}</p>
        {archived && <span className={styles.archived}>Arquivado</span>}
      </div>
      <nav aria-label="Navegação do evento">
        <ul className={styles.links}>
          {links.map(link => <li key={link.id}>
            <Link href={link.href} className={styles.link} aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          </li>)}
        </ul>
      </nav>
    </section>
    {children}
  </div>;
}
