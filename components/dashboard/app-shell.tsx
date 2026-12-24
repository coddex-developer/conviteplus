"use client";

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight, LogOut, Menu, Search, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo, BrandName } from "@/components/brand-logo";
import { ControlButton } from "@/components/ui/controls";
import { ProfileOptions, ProfileTransition } from "@/components/profile-switch";
import { ThemeMenu } from "@/components/ui/app-theme";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AppShellSearch } from "./app-shell-search";
import { activeShellHref, shellDestinations, type AppRole, type ShellLink, type ShellNavigation } from "./app-shell-navigation";

type Profile = { name: string; email?: string | null; picture?: string | null };
type Modal = "menu" | "search" | "account";
type Props = {
  role: AppRole;
  navigation: ShellNavigation;
  children: ReactNode;
  notifications: ReactNode;
  profile: Profile;
  organization?: string;
  summary?: ReactNode;
  accountSummary?: ReactNode;
  sidebarAccount?: ReactNode;
  compactSidebarAccount?: ReactNode;
  footer?: ReactNode;
  contentClassName?: string;
};

function Avatar({ profile, large = false }: { profile: Profile; large?: boolean }) {
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("");
  return <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-app-brand-soft font-semibold text-app-brand-ink ${large ? "size-14 text-lg" : "size-8 text-xs"}`}>
    {profile.picture ? <Image src={profile.picture} alt="" fill unoptimized sizes="56px" className="object-cover" referrerPolicy="no-referrer" /> : initials || <UserRound aria-hidden="true" className="size-5" />}
  </span>;
}

function Navigation({ navigation, activeHref, compact = false, onNavigate }: {
  navigation: ShellNavigation; activeHref?: string; compact?: boolean; onNavigate?: () => void;
}) {
  return <nav aria-label="Navegação principal" className="space-y-5">
    {navigation.groups.map(({ label, items }) => <div key={label} data-shell-group className="space-y-1">
      <p className={compact ? "sr-only" : "px-3 pb-1 text-xs font-semibold text-app-ink-muted"}>{label}</p>
      {items.map(({ href, label: name, icon: Icon }) => <Link key={href} href={href} onClick={onNavigate} title={compact ? name : undefined} aria-current={activeHref === href ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-app-lg px-3 text-sm font-medium transition-colors ${compact ? "justify-center" : "gap-3"} ${activeHref === href ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"}`}>
        <Icon aria-hidden="true" className="size-[18px] shrink-0" /><span className={compact ? "sr-only" : ""}>{name}</span>
      </Link>)}
    </div>)}
  </nav>;
}

/** Admin-only accordion. Other roles retain their existing navigation. */
function AdminNavigation({ navigation, activeHref, compact = false, onNavigate }: {
  navigation: ShellNavigation; activeHref?: string; compact?: boolean; onNavigate?: () => void;
}) {
  const id = useId();
  const activeGroup = navigation.groups.find(group => group.icon && group.items.some(item => item.href === activeHref))?.label ?? null;
  // A newly selected route reveals its own section; explicit toggles may collapse it.
  const [selection, setSelection] = useState<{ href?: string; group: string | null }>({ href: activeHref, group: activeGroup });
  const expanded = selection.href === activeHref ? selection.group : activeGroup;
  function itemLink({ href, label, icon: Icon }: ShellLink, nested = false) {
    const active = activeHref === href;
    return <Link key={href} href={href} onClick={onNavigate} title={compact ? label : undefined}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-11 min-w-0 items-center rounded-app-lg text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-app-ring ${compact ? "justify-center px-1" : "gap-2.5 px-3"} ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"} ${nested && !compact ? "min-h-11" : ""}`}>
      <Icon aria-hidden="true" className="size-[18px] shrink-0" />
      <span className={compact ? "sr-only" : "min-w-0 flex-1 leading-snug"}>{label}</span>
      {active && !compact && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-app-brand" />}
    </Link>;
  }
  return <nav aria-label="Navegação principal" data-admin-accordion className="space-y-2">
    {navigation.groups.map(({ label, items, icon: GroupIcon }, index) => {
      if (!GroupIcon) return <div key={label} data-shell-group className="space-y-1 border-b border-app-line pb-3">
        {!compact && <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-app-ink-muted">{label}</p>}
        {items.map(item => itemLink(item))}
      </div>;
      const open = expanded === label;
      const containsActive = activeGroup === label;
      const panelId = id + "-group-" + index;
      return <div key={label} data-shell-group className="min-w-0">
        <ControlButton type="button" aria-expanded={open} aria-controls={panelId}
          aria-label={label} title={compact ? label : undefined}
          onClick={() => setSelection({ href: activeHref, group: open ? null : label })}
          className={`flex min-h-11 w-full min-w-0 items-center rounded-app-lg text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-app-ring ${compact ? "justify-center px-1" : "gap-2.5 px-3 text-left"} ${containsActive ? "bg-app-brand-soft text-app-brand-ink" : open ? "bg-app-surface-muted text-app-ink" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"}`}>
          <GroupIcon aria-hidden="true" className="size-[18px] shrink-0" />
          <span className={compact ? "sr-only" : "min-w-0 flex-1 leading-snug"}>{label}</span>
          {!compact && <ChevronDown aria-hidden="true" className={`size-4 shrink-0 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />}
        </ControlButton>
        <div id={panelId} hidden={!open} className={compact ? "mt-1 space-y-1" : "ml-4 mt-1 space-y-0.5 border-l border-app-line pl-2"}>
          {items.map(item => itemLink(item, true))}
        </div>
      </div>;
    })}
  </nav>;
}

/** A shared presentation shell; role adapters supply only already-authorized display data. */
export function AppShell({ role, navigation, children, notifications, profile, organization, summary, accountSummary, sidebarAccount, compactSidebarAccount, footer, contentClassName = "px-4 py-6 sm:px-6 sm:py-9 lg:px-8 print:py-0" }: Props) {
  const pathname = usePathname(), router = useRouter();
  const [modal, setModal] = useState<{ kind: Modal; path: string } | null>(null);
  const [compact, setCompact] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null), searchButton = useRef<HTMLButtonElement>(null), accountButton = useRef<HTMLButtonElement>(null);
  const searchReturnFocus = useRef<HTMLElement | null>(null);
  const activeHref = activeShellHref(pathname, navigation);
  const activeLabel = shellDestinations(navigation).find(item => item.href === activeHref)?.label;
  const isOpen = (kind: Modal) => modal?.path === pathname && modal.kind === kind;
  const close = () => setModal(null);
  const closeOnLink = (event: MouseEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("a[href]")) close();
  };
  const openSearch = () => {
    searchReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setModal({ kind: "search", path: pathname });
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try { setCompact(localStorage.getItem(`conviteplus:${role}-nav-compact`) === "1"); } catch { /* Storage is optional. */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, [role]);
  useEffect(() => {
    const key = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "k" || event.repeat) return;
      if (event.target instanceof HTMLElement && event.target.closest('[role="dialog"]')) return;
      event.preventDefault();
      searchReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setModal({ kind: "search", path: pathname });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pathname]);

  function toggleCompact() {
    const next = !compact;
    setCompact(next);
    try { localStorage.setItem(`conviteplus:${role}-nav-compact`, next ? "1" : "0"); } catch { /* Navigation remains usable without storage. */ }
  }
  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch(navigation.logoutEndpoint, { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão. Tente novamente.");
      router.replace(navigation.loginHref); router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível sair.");
      setLoggingOut(false);
    }
  }

  return <div data-app-shell={role} className={`app-scope min-h-dvh bg-app-canvas text-app-ink lg:flex ${role !== "admin" ? "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200" : ""}`}>
    <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-app-md focus:bg-app-surface focus:p-3">Ir para o conteúdo</a>
    <aside data-shell-sidebar className={`sticky top-3 ml-3 hidden h-[calc(100dvh-1.5rem)] shrink-0 flex-col overflow-hidden rounded-[1.5rem] border border-app-line bg-app-surface lg:flex print:hidden ${compact ? "w-20" : "w-64"}`}>
      <div className="flex min-h-16 shrink-0 items-center gap-2 border-b border-app-line px-3">
        {!compact && <Link href={navigation.home} aria-label={navigation.title} className="flex min-w-0 flex-1 items-center gap-2">
          <BrandLogo alt="" icon width={36} height={36} className="size-9 shrink-0 rounded-lg" />
          <span className="min-w-0"><span className="block font-heading text-sm font-semibold"><BrandName/></span><span className="block truncate text-xs text-app-ink-muted">{organization || navigation.title}</span></span>
        </Link>}
        <ControlButton type="button" onClick={toggleCompact} aria-label={compact ? "Expandir menu lateral" : "Recolher menu lateral"} title={compact ? "Expandir menu lateral" : "Recolher menu lateral"} className="mx-auto inline-flex size-11 shrink-0 items-center justify-center rounded-app-lg hover:bg-app-surface-muted">
          {compact ? <ChevronRight aria-hidden="true" className="size-5" /> : <ChevronLeft aria-hidden="true" className="size-5" />}
        </ControlButton>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 py-4">
        {!compact && summary ? <div className="space-y-2 px-1">{summary}</div> : null}
        {role === "admin" ? <AdminNavigation navigation={navigation} activeHref={activeHref} compact={compact} /> : <Navigation navigation={navigation} activeHref={activeHref} compact={compact} />}
      </div>
      {role === "organizer" ? <div className="shrink-0 space-y-2 border-t border-app-line p-3">
        {compact ? compactSidebarAccount : sidebarAccount}
        <ControlButton type="button" aria-label="Sair da conta" title={compact ? "Sair da conta" : undefined} disabled={loggingOut} onClick={() => void logout()} className={`flex min-h-11 w-full items-center rounded-app-lg text-sm font-medium text-app-ink-muted hover:bg-app-surface-muted disabled:opacity-60 ${compact ? "justify-center" : "gap-3 px-3"}`}><LogOut aria-hidden="true" className="size-5 shrink-0" /><span className={compact ? "sr-only" : ""}>{loggingOut ? "Saindo…" : "Sair da conta"}</span></ControlButton>
      </div> : <div className="border-t border-app-line p-3 text-center text-xs text-app-ink-muted">{compact ? "Painel" : <><BrandName/> · Seu painel</>}</div>}
    </aside>
    <div data-dashboard-column className="flex min-w-0 flex-1 flex-col pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-0">
      <header data-shell-topbar className="sticky top-0 z-40 border-b border-app-line bg-app-canvas/95 backdrop-blur-xl print:hidden">
        <div className="flex min-h-16 items-center gap-1.5 px-3 sm:gap-3 sm:px-6 lg:px-8">
          <ControlButton ref={menuButton} type="button" aria-label="Abrir menu" aria-haspopup="dialog" aria-expanded={isOpen("menu")} onClick={() => setModal({ kind: "menu", path: pathname })} className="inline-flex size-11 shrink-0 items-center justify-center rounded-app-lg border border-app-line bg-app-surface lg:hidden"><Menu aria-hidden="true" className="size-5" /></ControlButton>
          <p className="hidden min-w-0 flex-1 truncate font-heading text-sm font-semibold sm:block">{activeLabel || navigation.title}</p>
          <ControlButton ref={searchButton} type="button" aria-label="Buscar no painel" aria-keyshortcuts="Control+k Meta+k" onClick={openSearch} className="inline-flex size-11 shrink-0 items-center justify-center gap-2 rounded-app-lg border border-app-line bg-app-surface text-sm text-app-ink-muted lg:h-11 lg:w-auto lg:max-w-64 lg:justify-start lg:px-3">
            <Search aria-hidden="true" className="size-5 shrink-0" /><span className="hidden truncate lg:inline">Buscar páginas</span><kbd className="ml-auto hidden shrink-0 rounded border border-app-line px-1.5 py-0.5 text-[10px] xl:inline">Ctrl / ⌘ K</kbd>
          </ControlButton>
          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
            {notifications}
            <ThemeMenu key={pathname} />
            <ControlButton ref={accountButton} type="button" aria-label="Abrir menu de perfil" aria-haspopup="dialog" aria-expanded={isOpen("account")} onClick={() => setModal({ kind: "account", path: pathname })} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-app-line bg-app-surface p-1.5 sm:pr-3">
              <Avatar profile={profile} /><span className="hidden max-w-36 truncate text-sm font-medium xl:inline">{profile.name}</span>
            </ControlButton>
          </div>
        </div>
      </header>
      <div data-dashboard-content id="main-content" tabIndex={-1} className={`min-w-0 flex-1 outline-none ${contentClassName}`}>{children}</div>
      {footer}
    </div>
    <nav data-dashboard-quick-nav aria-label="Navegação rápida" style={{ gridTemplateColumns: `repeat(${navigation.quickLinks.length},minmax(0,1fr))` }} className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid rounded-[1.5rem] border border-app-line bg-app-surface/95 p-1.5 shadow-app-lg backdrop-blur-xl lg:hidden print:hidden">
      {navigation.quickLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={close} aria-label={label} aria-current={activeHref === href ? "page" : undefined} className={`flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-app-lg px-0.5 text-[10px] font-semibold ${activeHref === href ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}><Icon aria-hidden="true" className="size-[18px]" /><span className="max-w-full text-center leading-tight">{href === navigation.home ? "Início" : role === "admin" && href === "/admin/planos" ? "Planos" : role === "admin" && href === "/admin/organizadores" ? "Orgs." : role === "admin" && href === "/admin/configuracoes" ? "Ajustes" : label}</span></Link>)}
    </nav>
    <Dialog open={isOpen("menu")} onOpenChange={next => !next && close()}>
      <DialogContent finalFocus={menuButton} onClick={closeOnLink} showCloseButton={false}
        className={`left-0 top-0 h-dvh max-h-dvh w-[min(22rem,calc(100%-2rem))] translate-x-0 translate-y-0 rounded-l-none rounded-r-2xl sm:max-w-sm ${role === "admin" ? "flex flex-col gap-0 overflow-hidden p-0" : "content-start"}`}>
        <DialogHeader className={role === "admin" ? "shrink-0 gap-0 border-b border-app-line px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]" : undefined}>
          <div className="flex items-center justify-between gap-2"><DialogTitle>Menu de navegação</DialogTitle><ControlButton type="button" aria-label="Fechar menu" onClick={close} className="inline-flex size-11 shrink-0 items-center justify-center rounded-app-lg hover:bg-app-surface-muted"><X aria-hidden="true" className="size-5" /></ControlButton></div>
          <DialogDescription>{organization || navigation.title}</DialogDescription>
        </DialogHeader>
        {role === "admin" ? (
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]" data-admin-menu-scroll>
            {summary}
            <AdminNavigation navigation={navigation} activeHref={activeHref} onNavigate={close} />
          </div>
        ) : <>
          {summary}
          <Navigation navigation={navigation} activeHref={activeHref} onNavigate={close} />
          {role === "organizer" && <div className="space-y-2 border-t border-app-line pt-3">{sidebarAccount}<ControlButton type="button" disabled={loggingOut} onClick={() => void logout()} className="flex min-h-11 w-full items-center gap-3 rounded-app-lg px-3 text-sm font-medium text-app-ink-muted hover:bg-app-surface-muted disabled:opacity-60"><LogOut aria-hidden="true" className="size-5 shrink-0" />{loggingOut ? "Saindo…" : "Sair da conta"}</ControlButton></div>}
        </>}
      </DialogContent>
    </Dialog>
    <Dialog open={isOpen("account")} onOpenChange={next => !next && close()}>
      <DialogContent finalFocus={accountButton} onClick={closeOnLink}><DialogHeader><DialogTitle>Seu perfil</DialogTitle><DialogDescription>Gerencie sua conta na plataforma.</DialogDescription></DialogHeader>
        <div className="flex items-center gap-3 rounded-app-xl bg-app-surface-muted p-4"><Avatar profile={profile} large /><div className="min-w-0"><p className="break-words font-heading text-lg font-semibold">{profile.name}</p>{profile.email && <p className="break-all text-xs text-app-ink-muted">{profile.email}</p>}</div></div>
        {role !== "admin" && <ProfileOptions close={close} />}
        {accountSummary}
        <nav aria-label="Opções da conta" className="space-y-1">{navigation.accountLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={close} className="flex min-h-11 items-center gap-3 rounded-app-lg px-3 py-2 text-sm font-medium hover:bg-app-surface-muted"><Icon aria-hidden="true" className="size-5 shrink-0" />{label}</Link>)}</nav>
        <ControlButton type="button" disabled={loggingOut} onClick={() => void logout()} className="flex min-h-11 items-center justify-center gap-2 rounded-app-lg border border-app-line px-4 py-2 text-sm font-medium disabled:opacity-60"><LogOut aria-hidden="true" className="size-5" />{loggingOut ? "Saindo…" : "Sair da conta"}</ControlButton>
      </DialogContent>
    </Dialog>
    {role !== "admin" && <ProfileTransition avatar={<Avatar profile={profile} large />} />}
    <AppShellSearch key={pathname} navigation={navigation} open={isOpen("search")} onOpenChange={next => next ? openSearch() : close()} restoreFocus={() => searchReturnFocus.current?.isConnected ? searchReturnFocus.current : searchButton.current} />
  </div>;
}
