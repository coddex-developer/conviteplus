"use client";

import { useEffect, useRef } from "react";
import { Archive, CheckCheck, Flag, Settings2, CreditCard, LayoutGrid, MessageCircle, RefreshCw, Search, UserRoundPlus, X } from "lucide-react";
import { ControlButton, ControlInput } from "@/components/ui/controls";
import type { NotificationCategory, NotificationFeed, NotificationFilter } from "@/lib/notification-center/types";
import { categoryLabels } from "./notification-utils";
import styles from "./notification-center.module.css";

type Props = {
  searchOpen: boolean; more: boolean; onMarkRead?: () => void; onPreferences?: () => void;
  filter: NotificationFilter; category: NotificationCategory | "all"; search: string; counts?: NotificationFeed["counts"];
  onFilter: (filter: NotificationFilter) => void; onCategory: (category: NotificationCategory | "all") => void; onSearch: (value: string) => void;
};
const tabs = [["all", "Todas"], ["unread", "Não lidas"], ["important", "Importantes"], ["archived", "Arquivadas"]] as const;
const categories = [["all", LayoutGrid], ["requests", UserRoundPlus], ["activity", RefreshCw], ["billing", CreditCard], ["support", MessageCircle]] as const;

export function NotificationFilters({ filter, category, search, counts, onFilter, onCategory, onSearch, searchOpen, more, onMarkRead, onPreferences }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { if (searchOpen) input.current?.focus(); }, [searchOpen]);
  return <div className={styles.toolbar}>
    <div role="group" aria-label="Situação das notificações" className={styles.tabs}>
      {tabs.slice(0, 2).map(([key, label]) => <ControlButton key={key} type="button" className={styles.tab} aria-pressed={filter === key} onClick={() => onFilter(key)}>
        {label}{key === "unread" && Boolean(counts?.unread) && <span className={styles.tabCount}>{counts!.unread > 99 ? "99+" : counts!.unread}</span>}
      </ControlButton>)}
    </div>
    {(filter === "important" || filter === "archived" || category !== "all") && <div className={styles.applied}>
      {filter !== "all" && filter !== "unread" && <ControlButton type="button" className={styles.textButton} onClick={() => onFilter("all")}>{filter === "important" ? "Importantes" : "Arquivadas"}<X size={15} aria-label="Remover filtro" /></ControlButton>}
      {category !== "all" && <ControlButton type="button" className={styles.textButton} onClick={() => onCategory("all")}>{categoryLabels[category]}<X size={15} aria-label="Remover categoria" /></ControlButton>}
    </div>}
    {searchOpen && <div className={styles.search}>
      <Search className={styles.searchIcon} size={18} strokeWidth={1.8} aria-hidden="true" />
      <ControlInput ref={input} type="search" className={styles.searchInput} aria-label="Buscar nas notificações" placeholder="Buscar nas notificações" autoComplete="off" maxLength={120} value={search} onChange={event => onSearch(event.currentTarget.value)} />
      {search && <ControlButton type="button" className={styles.searchClear} aria-label="Limpar busca" onClick={() => onSearch("")}><X size={16} aria-hidden="true" /></ControlButton>}
    </div>}
    {more && <div className={styles.options}>
      <div className={styles.applied}>
        {tabs.slice(2).map(([key, label]) => {
          const Icon = key === "important" ? Flag : Archive;
          return <ControlButton type="button" key={key} className={styles.action} aria-pressed={filter === key} onClick={() => onFilter(key)}><Icon size={16} aria-hidden="true" />{label}</ControlButton>;
        })}
      </div>
      <div role="group" aria-label="Categoria das notificações" className={styles.categories}>
      {categories.map(([key, Icon]) => <ControlButton key={key} type="button" className={styles.category} aria-pressed={category === key} onClick={() => onCategory(key)}>
        <Icon size={14} aria-hidden="true" />{key === "all" ? "Tudo" : categoryLabels[key]}
      </ControlButton>)}
      </div>
      {onMarkRead && <ControlButton type="button" className={styles.textButton} onClick={onMarkRead}><CheckCheck size={17} aria-hidden="true" />Marcar esta página como lida</ControlButton>}
      {onPreferences && <ControlButton type="button" className={styles.textButton} onClick={onPreferences}><Settings2 size={17} aria-hidden="true" />Preferências de notificações</ControlButton>}
    </div>}
  </div>;
}
