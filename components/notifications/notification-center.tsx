"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import Link from "next/link";
import { Archive, Bell, CheckCheck, Ellipsis, Search, X, ChevronLeft, ChevronRight, Inbox, Mail, RefreshCw, SearchX, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ControlButton } from "@/components/ui/controls";
import { useConfirmAction } from "@/components/ui/use-confirm-action";
import type { NotificationCategory, NotificationFilter, NotificationItem, NotificationMutationAction, NotificationRole } from "@/lib/notification-center/types";
import type { NotificationPreferencesResponse } from "@/lib/notification-center/preferences-types";
import { NotificationDetail } from "./notification-detail";
import { NotificationFilters } from "./notification-filters";
import { NotificationList } from "./notification-list";
import { NotificationPreferencesDialog } from "./notification-preferences";
import { broadcastNotifications, notificationRequest } from "./notification-utils";
import { useNotificationFeed } from "./use-notification-feed";
import styles from "./notification-center.module.css";

type Props = { role: NotificationRole; compact?: boolean; closeRef?: Ref<HTMLButtonElement>; initialCategory?: NotificationCategory | "all"; initialFilter?: NotificationFilter; initialPreferencesOpen?: boolean; onNavigate?: () => void };
export function NotificationCenter({ role, compact = false, closeRef, initialCategory = "all", initialFilter = "all", initialPreferencesOpen = false, onNavigate }: Props) {
  const [searchOpen, setSearchOpen] = useState(false), [more, setMore] = useState(false);
  const options = useRef<HTMLButtonElement>(null);
  const [category, setCategory] = useState(initialCategory), [filter, setFilter] = useState(initialFilter);
  const [search, setSearch] = useState(""), [query, setQuery] = useState(""), [page, setPage] = useState(1);
  const [selected, setSelected] = useState<NotificationItem | null>(null);
  const [busy, setBusy] = useState(false), [settingsOpen, setSettingsOpen] = useState(initialPreferencesOpen), [grouped, setGrouped] = useState(true);
  const busyRef = useRef(false), lastTrigger = useRef<HTMLButtonElement | null>(null), listHeading = useRef<HTMLDivElement>(null);
  const { data, loading, error, refresh } = useNotificationFeed(role, { category, filter, q: query, page, pageSize: 20 });
  const { confirmAction, confirmationDialog } = useConfirmAction();
  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    const controller = new AbortController();
    notificationRequest<NotificationPreferencesResponse>(`/api/notification-center/preferences?role=${role}`, { signal: controller.signal })
      .then(result => setGrouped(result.preferences.groupByEvent)).catch(() => { /* The inbox remains usable if preferences are temporarily unavailable. */ });
    return () => controller.abort();
  }, [role]);
  if (data && !loading && !error && page > data.pagination.totalPages && page > 1) setPage(Math.max(1, data.pagination.totalPages));

  function back() {
    setSelected(null);
    requestAnimationFrame(() => {
      if (lastTrigger.current?.isConnected) lastTrigger.current.focus();
      else listHeading.current?.focus();
    });
  }
  async function mutate(action: NotificationMutationAction, items: NotificationItem[], silent = false) {
    if (busyRef.current || items.length === 0) return;
    busyRef.current = true; setBusy(true);
    try {
      const result = await notificationRequest<{ updated: number }>(`/api/notification-center?role=${role}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ role, action, ids: items.map(item => item.id) }),
      });
      if (result.updated < 1) { refresh(); throw new Error("Esta notificação foi atualizada. Recarregue a lista para continuar."); }
      const now = new Date().toISOString();
      setSelected(current => current && items.some(item => item.id === current.id) ? { ...current, ...(action === "read" ? { readAt: now } : action === "unread" ? { readAt: null } : { archivedAt: action === "archive" ? now : null }) } : current);
      broadcastNotifications(role);
      if (!silent) {
        const label = action === "read" ? "Notificações marcadas como lidas" : action === "unread" ? "Notificação marcada como não lida" : action === "archive" ? "Notificação arquivada" : "Notificação restaurada";
        toast.success(label, action === "archive" ? { action: { label: "Desfazer", onClick: () => { void mutate("restore", items); } } } : undefined);
      }
    } catch (reason) { refresh(); setSelected(null); toast.error(reason instanceof Error ? reason.message : "Não foi possível atualizar as notificações."); }
    finally { busyRef.current = false; setBusy(false); }
  }
  function select(item: NotificationItem, trigger: HTMLButtonElement) {
    if (busyRef.current) return;
    setMore(false); lastTrigger.current = trigger; setSelected(item);
    // Opening the bell never marks the feed as read. Only the chosen detail does.
    if (item.canMarkUnread && !item.readAt) void mutate("read", [item], true);
  }
  async function decide(item: NotificationItem, decision: "approved" | "rejected") {
    if (!item.decision || busyRef.current) return;
    if (decision === "rejected" && !await confirmAction("A pessoa receberá a resposta de que o pedido de participação foi recusado.", { title: "Recusar este pedido?", confirmLabel: "Recusar pedido", destructive: true })) return;
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true);
    try {
      await notificationRequest(item.decision.endpoint, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ decision, ...(role === "organizer" ? { requestId: item.decision.requestId } : {}) }) });
      setSelected(null); broadcastNotifications(role);
      toast.success(decision === "approved" ? "Pedido aprovado" : "Pedido recusado");
      requestAnimationFrame(() => listHeading.current?.focus());
    } catch (reason) { toast.error(reason instanceof Error ? reason.message : "Não foi possível responder ao pedido."); }
    finally { busyRef.current = false; setBusy(false); }
  }
  const unreadPage = data?.items.filter(item => item.canMarkUnread && !item.readAt) ?? [];
  const filtered = category !== "all" || Boolean(query);
  return <section className={`${styles.center} ${compact ? styles.compact : ""}`} data-notification-center data-selected={Boolean(selected)} aria-label={compact ? "Caixa de notificações" : "Central de notificações"}>
    <header className={compact ? styles.drawerHeader : styles.header}>
      {compact ? <>
        <DialogTitle className={styles.drawerTitle}>Notificações</DialogTitle>
        <DialogDescription className="sr-only">Abra um aviso para ler os detalhes.</DialogDescription>
      </> : <h1 className={styles.title}>Central de notificações</h1>}
      <div className={styles.headerActions}>
        {(!compact || !selected) && <>
          <ControlButton type="button" className={styles.iconButton} aria-label={searchOpen ? "Fechar busca" : "Buscar notificações"} aria-expanded={searchOpen}
            onClick={() => {
              setSelected(null); setMore(false); setSearchOpen(!searchOpen);
              if (searchOpen) { setSearch(""); setQuery(""); setPage(1); }
            }}><Search size={20} aria-hidden="true" /></ControlButton>
          <ControlButton ref={options} type="button" className={styles.iconButton} aria-label="Mais opções de notificações" aria-expanded={more}
            onClick={() => { setSelected(null); setMore(!more); }}><Ellipsis size={22} aria-hidden="true" /></ControlButton>
          {!compact && <ControlButton type="button" className={styles.iconButton} onClick={() => setSettingsOpen(true)} aria-label="Preferências de notificações"><Settings2 size={19} aria-hidden="true" /></ControlButton>}
        </>}
        {compact && <ControlButton ref={closeRef} type="button" className={styles.iconButton} aria-label="Fechar notificações" onClick={onNavigate}><X size={21} aria-hidden="true" /></ControlButton>}
      </div>
    </header>
    <div className={compact ? styles.drawerBody : undefined}>
    <div className={styles.layout}>
      <div className={styles.inbox} ref={listHeading} tabIndex={-1}>
        <NotificationFilters filter={filter} category={category} search={search} counts={data?.counts}
          searchOpen={searchOpen} more={more} onPreferences={compact ? () => setSettingsOpen(true) : undefined}
          onMarkRead={busy || loading || error || !unreadPage.length || search.trim() !== query ? undefined : () => {
            setMore(false); options.current?.focus(); void mutate("read", unreadPage);
          }}
          onSearch={value => { setSearch(value); setSelected(null); }}
          onCategory={value => { setCategory(value); setPage(1); setSelected(null); }}
          onFilter={value => { setFilter(value); setPage(1); setSelected(null); setMore(false); listHeading.current?.focus(); }} />
        <span className="sr-only" aria-live="polite">{!loading && !error && data ? `${data.pagination.total} ${data.pagination.total === 1 ? "notificação" : "notificações"}` : ""}</span>
        {error ? <div className={styles.error} role="alert"><p>{error}</p><ControlButton type="button" className={styles.textButton} onClick={refresh}><RefreshCw size={15} aria-hidden="true" />Tentar novamente</ControlButton></div>
          : loading ? <div role="status" aria-label="Carregando notificações" className="py-2"><span className="sr-only">Carregando notificações</span>{[1, 2, 3, 4].map(key => <div key={key} className={styles.skeleton} />)}</div>
          : data?.items.length ? <NotificationList items={data.items} now={data.serverTime} grouped={grouped} selectedId={selected?.id} busy={busy} onSelect={select} />
          : <EmptyInbox filter={filter} filtered={filtered} onReset={() => { setSearch(""); setQuery(""); setCategory("all"); setFilter("all"); setPage(1); }} />}
        {data && data.pagination.totalPages > 1 && <nav className={styles.pagination} aria-label="Páginas de notificações">
          <ControlButton type="button" className={styles.iconButton} disabled={page <= 1 || loading || busy} aria-label="Página anterior" onClick={() => { setPage(value => value - 1); setSelected(null); listHeading.current?.focus(); }}><ChevronLeft size={17} aria-hidden="true" /></ControlButton>
          <span>Página {data.pagination.page} de {data.pagination.totalPages}</span>
          <ControlButton type="button" className={styles.iconButton} disabled={page >= data.pagination.totalPages || loading || busy} aria-label="Próxima página" onClick={() => { setPage(value => value + 1); setSelected(null); listHeading.current?.focus(); }}><ChevronRight size={17} aria-hidden="true" /></ControlButton>
        </nav>}
      </div>
      <NotificationDetail item={selected} busy={busy} onBack={back} onAction={(action, items) => { void mutate(action, items); }} onDecision={(item, decision) => { void decide(item, decision); }} onNavigate={onNavigate} />
    </div>
    </div>
    {!compact && role === "admin" && <Link className={styles.footerLink} href="/admin/notificacoes/emails"><Mail size={16} aria-hidden="true" />Consultar histórico de e-mails enviados</Link>}
    {settingsOpen && <NotificationPreferencesDialog role={role} open onOpenChange={setSettingsOpen} onSaved={preferences => setGrouped(preferences.groupByEvent)} />}
    {confirmationDialog}
  </section>;
}

function EmptyInbox({ filter, filtered, onReset }: { filter: NotificationFilter; filtered: boolean; onReset: () => void }) {
  const Icon = filtered ? SearchX : filter === "archived" ? Archive : filter === "unread" ? CheckCheck : filter === "important" ? Bell : Inbox;
  const title = filtered ? "Nenhuma notificação encontrada" : filter === "archived" ? "Seu arquivo está vazio" : filter === "unread" ? "Você está em dia" : filter === "important" ? "Tudo sob controle" : "As novidades começam por aqui";
  const description = filtered ? "Tente outro termo ou altere os filtros para encontrar o que procura." : filter === "archived" ? "As notificações que você arquivar ficam aqui e podem ser restauradas." : filter === "unread" ? "Não há notificações não lidas. Suas atualizações continuam disponíveis em Todas." : filter === "important" ? "Nenhuma notificação requer atenção neste momento." : "Quando houver uma nova atualização para sua conta, ela aparecerá neste espaço.";
  return <div className={styles.empty}><span className={styles.emptyIcon}><Icon size={29} strokeWidth={1.4} aria-hidden="true" /></span><h3>{title}</h3><p>{description}</p>{(filtered || filter !== "all") && <ControlButton type="button" className={styles.textButton} onClick={onReset}>Ver todas as notificações</ControlButton>}</div>;
}
