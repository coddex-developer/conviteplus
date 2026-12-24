"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore, ArrowLeft, ArrowUpRight, Bell, Check, CheckCheck, Clock3, Mail, MailOpen, X } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";
import type { NotificationItem, NotificationMutationAction } from "@/lib/notification-center/types";
import { NotificationIcon } from "./notification-list";
import { categoryLabels, noticeDate } from "./notification-utils";
import styles from "./notification-center.module.css";

type Props = { item: NotificationItem | null; busy: boolean; onBack: () => void; onAction: (action: NotificationMutationAction, items: NotificationItem[]) => void; onDecision: (item: NotificationItem, decision: "approved" | "rejected") => void; onNavigate?: () => void };
export function NotificationDetail({ item, busy, onBack, onAction, onDecision, onNavigate }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const itemId = item?.id;
  useEffect(() => { if (itemId) heading.current?.focus({ preventScroll: false }); }, [itemId]);
  if (!item) return <aside className={`${styles.detail} ${styles.detailEmpty}`}>
    <span className={styles.emptyIcon}><Bell size={30} strokeWidth={1.3} aria-hidden="true" /></span>
    <h2>Detalhes da notificação</h2>
    <p>Selecione uma notificação para ver os detalhes e as próximas ações.</p>
  </aside>;
  const unread = item.canMarkUnread && !item.readAt;
  return <aside className={styles.detail} aria-label="Detalhes da notificação">
    <div className={styles.detailTop}>
      <ControlButton type="button" className={`${styles.textButton} ${styles.back}`} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Voltar à lista</ControlButton>
      <span className={styles.detailCategory}>{categoryLabels[item.category]}</span>
      <ControlButton type="button" className={styles.iconButton} aria-label="Fechar detalhes" onClick={onBack}><X size={17} aria-hidden="true" /></ControlButton>
    </div>
    <NotificationIcon tone={item.tone} symbol={item.symbol} size={21} />
    <h2 ref={heading} tabIndex={-1} className={styles.detailTitle}>{item.title}</h2>
    <p className={styles.detailDescription}>{item.description}</p>
    <p className={styles.detailTime}><Clock3 size={13} aria-hidden="true" /><time dateTime={item.createdAt}>Recebida em {noticeDate(item.createdAt)}</time></p>
    {item.details.length > 0 && <dl className={styles.detailFields}>{item.details.map((detail, index) => <div className={styles.detailField} key={`${detail.label}-${index}`}><dt>{detail.label}</dt><dd>{detail.value}</dd></div>)}</dl>}
    {item.decision && !item.archivedAt && <section className={styles.decision} aria-label="Responder solicitação">
      <p>Este pedido aguarda sua decisão. Ao aprovar, a pessoa poderá participar do evento.</p>
      <div className={styles.detailActions}>
        <ControlButton type="button" className={`${styles.action} ${styles.primary}`} disabled={busy} onClick={() => onDecision(item, "approved")}><Check size={16} aria-hidden="true" />Aprovar pedido</ControlButton>
        <ControlButton type="button" className={`${styles.action} ${styles.danger}`} disabled={busy} onClick={() => onDecision(item, "rejected")}><X size={16} aria-hidden="true" />Recusar pedido</ControlButton>
      </div>
    </section>}
    {item.href && <div className={styles.detailActions}><Link href={item.href} className={`${styles.action} ${!item.decision ? styles.primary : ""}`} onClick={onNavigate}>{item.actionLabel}<ArrowUpRight size={16} aria-hidden="true" /></Link></div>}
    <div className={styles.detailActions}>
      {item.canMarkUnread && <ControlButton type="button" className={styles.action} disabled={busy} onClick={() => onAction(unread ? "read" : "unread", [item])}>
        {unread ? <MailOpen size={16} aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />}{unread ? "Marcar como lida" : "Marcar como não lida"}
      </ControlButton>}
      <ControlButton type="button" className={styles.action} disabled={busy} onClick={() => onAction(item.archivedAt ? "restore" : "archive", [item])}>
        {item.archivedAt ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}{item.archivedAt ? "Restaurar" : "Arquivar"}
      </ControlButton>
    </div>
    <p className={styles.hint}>{item.archivedAt ? "Arquivada. Você pode restaurá-la quando precisar." : item.canMarkUnread && !unread ? <><CheckCheck size={13} className="mr-1 inline" aria-hidden="true" />Você leu esta notificação.</> : "As notificações ficam disponíveis no seu histórico."}</p>
  </aside>;
}
