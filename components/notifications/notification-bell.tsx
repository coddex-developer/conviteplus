"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, X } from "lucide-react";
import { ControlButton } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { NotificationRole } from "@/lib/notification-center/types";
import { NotificationCenter } from "./notification-center";
import { notificationPaths } from "./notification-utils";
import { useNotificationFeed } from "./use-notification-feed";
import styles from "./notification-center.module.css";

export function NotificationBell({ role }: { role: NotificationRole }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null), close = useRef<HTMLButtonElement>(null);
  const { data, error, refresh } = useNotificationFeed(role, { category: "all", filter: "all", q: "", page: 1, pageSize: 1 });
  const unread = data?.counts.unread ?? 0;
  return <>
    <ControlButton ref={trigger} type="button" className={`${styles.iconButton} ${styles.bell}`} aria-label={error ? "Notificações, atualização indisponível" : `Notificações${unread ? `, ${unread} não lidas` : ""}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => { refresh(); setOpen(true); }}>
      <Bell size={20} strokeWidth={1.7} aria-hidden="true" />
      {(unread > 0 || error) && <span className={styles.badge} aria-hidden="true">{error ? "!" : unread > 99 ? "99+" : unread}</span>}
    </ControlButton>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent viewportClassName={styles.drawerViewport} className={styles.drawer} showCloseButton={false} initialFocus={close} finalFocus={trigger}>
        <header className={styles.drawerHeader}>
          <div><DialogTitle className="text-xl tracking-tight">Notificações</DialogTitle><DialogDescription>Suas novidades, sem perder o que importa.</DialogDescription></div>
          <ControlButton ref={close} type="button" className={styles.iconButton} aria-label="Fechar notificações" onClick={() => setOpen(false)}><X size={19} aria-hidden="true" /></ControlButton>
        </header>
        <div className={styles.drawerBody}>{open && <NotificationCenter role={role} compact onNavigate={() => setOpen(false)} />}</div>
        <footer className={styles.drawerFooter}><span className="text-xs text-app-ink-muted">ConvitePlus</span><Link href={notificationPaths[role]} className={styles.textButton} onClick={() => setOpen(false)}>Abrir central completa<ArrowUpRight size={15} aria-hidden="true" /></Link></footer>
      </DialogContent>
    </Dialog>
  </>;
}
