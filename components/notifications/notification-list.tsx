"use client";

import { useId, useState } from "react";
import { Bell, CheckCheck, CheckCircle2, ChevronDown, ChevronUp, CreditCard, Flag, MessageCircle, RefreshCw, UserRoundPlus } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";
import type { NotificationItem, NotificationTone } from "@/lib/notification-center/types";
import { noticeDay, noticeTime } from "./notification-utils";
import styles from "./notification-center.module.css";

export function NotificationIcon({ tone, size = 19 }: { tone: NotificationTone; size?: number }) {
  const Icon = ({ request: UserRoundPlus, activity: RefreshCw, success: CheckCircle2, warning: Bell, billing: CreditCard, support: MessageCircle })[tone];
  return <span className={styles.rowIcon} data-tone={tone}><Icon size={size} strokeWidth={1.7} aria-hidden="true" /></span>;
}

type Props = { items: NotificationItem[]; now: string; selectedId?: string; grouped: boolean; busy: boolean; onSelect: (item: NotificationItem, trigger: HTMLButtonElement) => void };
export function NotificationList({ items, now, selectedId, grouped, busy, onSelect }: Props) {
  const prefix = useId();
  const days = new Map<string, { label: string; items: NotificationItem[] }>();
  for (const item of items) {
    const day = noticeDay(item.createdAt, now);
    if (!days.has(day.key)) days.set(day.key, { label: day.label, items: [] });
    days.get(day.key)!.items.push(item);
  }
  return <div>{Array.from(days, ([key, day]) => {
    const groups = new Map<string, NotificationItem[]>();
    for (const item of day.items) {
      const group = grouped && item.category === "activity" && item.groupKey ? item.groupKey : item.id;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(item);
    }
    return <section key={key} aria-labelledby={`${prefix}-${key}`}>
      <h3 className={styles.day} id={`${prefix}-${key}`}>{day.label}</h3>
      <ul className={styles.items}>{Array.from(groups, ([group, notices]) => <li key={group}>
        {notices.length > 1
          ? <ActivityGroup items={notices} now={now} selectedId={selectedId} grouped={grouped} busy={busy} onSelect={onSelect} />
          : <NotificationRow item={notices[0]} now={now} selected={selectedId === notices[0].id} disabled={busy} onSelect={onSelect} />}
      </li>)}</ul>
    </section>;
  })}</div>;
}

function ActivityGroup({ items, now, selectedId, busy, onSelect }: Props) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const unread = items.filter(item => item.canMarkUnread && !item.readAt).length;
  return <>
    <ControlButton type="button" className={styles.row} aria-expanded={expanded} aria-controls={id} onClick={() => setExpanded(value => !value)} data-unread={unread > 0}>
      <NotificationIcon tone="activity" />
      <span><span className={styles.rowTitle}>{items.length} atualizações no evento</span>
        <span className={styles.rowDescription}>{items[0].eventName || "Respostas dos convidados"}</span>
        <span className={styles.groupHint}>{expanded ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}{expanded ? "Recolher atualizações" : "Ver atualizações desta página"}</span>
      </span>
      <span className={styles.rowMeta}><time dateTime={items[0].createdAt}>{noticeTime(items[0].createdAt, now)}</time>{unread > 0 && <span className={styles.tabCount}>{unread}<span className="sr-only"> não lidas</span></span>}</span>
    </ControlButton>
    <ul id={id} className={styles.groupItems} hidden={!expanded}>{expanded && items.map(item => <li key={item.id}><NotificationRow item={item} now={now} selected={selectedId === item.id} disabled={busy} onSelect={onSelect} /></li>)}</ul>
  </>;
}

function NotificationRow({ item, now, selected, disabled, onSelect }: { item: NotificationItem; now: string; selected: boolean; disabled: boolean; onSelect: Props["onSelect"] }) {
  const unread = item.canMarkUnread && !item.readAt;
  return <ControlButton type="button" className={styles.row} aria-pressed={selected} data-unread={unread} disabled={disabled} onClick={event => onSelect(item, event.currentTarget)}>
    <NotificationIcon tone={item.tone} />
    <span>
      <span className={styles.rowTitle}>{item.title}</span>
      <span className={styles.rowDescription}>{item.description}</span>
      {item.eventName && !item.description.includes(item.eventName) && <span className={styles.rowEvent}>{item.eventName}</span>}
      {item.important && <span className={styles.priority}><Flag size={11} aria-hidden="true" />Requer atenção</span>}
    </span>
    <span className={styles.rowMeta}>
      <time dateTime={item.createdAt}>{noticeTime(item.createdAt, now)}</time>
      {unread ? <span className={styles.dot}><span className="sr-only">Não lida</span></span> : item.canMarkUnread ? <CheckCheck size={14} aria-label="Lida" /> : null}
    </span>
  </ControlButton>;
}
