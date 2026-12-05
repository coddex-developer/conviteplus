"use client";

import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, CreditCard, LayoutDashboard, LifeBuoy, LogOut, Menu, Ticket, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { OrganizerRequestBell } from "@/components/organizer/organizer-request-bell";

const items = [
  { href: "/organizador", title: "Visão geral", icon: LayoutDashboard },
  { href: "/organizador/eventos", title: "Meus eventos", icon: CalendarDays },
  { href: "/organizador/assinatura", title: "Assinatura", icon: CreditCard },
  { href: "/organizador/ajuda", title: "Ajuda", icon: LifeBuoy },
  { href: "/organizador/conta", title: "Minha conta", icon: UserRound },
];

function CreditBalance({ count, className }: { count: number; className?: string }) {
  return (
    <Link href="/organizador/assinatura" aria-label={`${count} ${count === 1 ? "crédito disponível" : "créditos disponíveis"}. Ver planos e pagamentos.`}
      className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full border border-app-brand/15 bg-app-brand-soft px-2.5 py-1.5 text-xs font-semibold text-app-brand-ink tabular-nums hover:border-app-brand/50 focus-visible:outline-2 focus-visible:outline-app-ring ${className ?? ""}`}>
      <Ticket aria-hidden="true" className="size-4" />
      <CreditOdometer value={count} /> {count === 1 ? "crédito" : "créditos"}
    </Link>
  );
}

export function OrganizerHeader({ organization, availableCredits }: { organization: string; availableCredits: number }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setCompact(localStorage.getItem("conviteplus:organizer-nav-compact") === "1");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  function toggleCompact() {
    setCompact((current) => {
      const next = !current;
      localStorage.setItem("conviteplus:organizer-nav-compact", next ? "1" : "0");
      return next;
    });
  }

  async function signOut() {
    try {
      setLeaving(true);
      const response = await fetch("/api/organizador/auth", { method: "DELETE" });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      router.replace("/entrar");
      router.refresh();
    } catch {
      toast.error("Não foi possível sair. Tente novamente.");
      setLeaving(false);
    }
  }

  return (
    <>
      <aside className={`sticky top-3 ml-3 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-[1.75rem] border border-app-line bg-app-surface-muted/75 transition-[width] lg:flex print:hidden ${compact ? "w-20" : "w-64"}`}>
        <div className="flex h-20 items-center gap-2 border-b border-app-line px-4">
          <Link href="/organizador" aria-label="ConvitePlus, visão geral" className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-app-brand-soft">
              <Image src="/images/logoIcon.ico" alt="" width={30} height={30} className="size-8 rounded-xl" />
            </span>
            <span className={`min-w-0 ${compact ? "hidden" : ""}`}>
              <span className="block text-[10px] font-semibold tracking-[0.14em] text-app-ink-muted uppercase">ConvitePlus</span>
              <span className="block truncate font-heading text-sm font-semibold">{organization}</span>
            </span>
          </Link>
          {!compact && <OrganizerRequestBell />}
          <Button type="button" size="icon" variant="ghost" aria-label={compact ? "Expandir menu lateral" : "Recolher menu lateral"} title={compact ? "Expandir menu lateral" : "Recolher menu lateral"} onClick={toggleCompact}>
            {compact ? <ChevronRight /> : <ChevronLeft />}
          </Button>
        </div>
        {!compact && <CreditBalance count={availableCredits} className="mx-4 mt-3" />}
        {compact && <div className="mx-auto mt-3"><OrganizerRequestBell /></div>}
        <nav aria-label="Navegação do organizador" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-5 cp-scrollbar">
          {items.map(({ href, title, icon: Icon }) => {
            const active = pathname === href || (href !== "/organizador" && pathname.startsWith(href + "/"));
            return <Link key={href} href={href} aria-current={active ? "page" : undefined}
              title={compact ? title : undefined}
              className={`flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium transition ${compact ? "justify-center" : "gap-3"} ${active ? "bg-app-brand text-app-brand-fg shadow-app-xs" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"}`}>
              <Icon size={18} aria-hidden="true" /><span className={compact ? "sr-only" : ""}>{title}</span>
            </Link>;
          })}
          <Button type="button" variant="ghost" title={compact ? "Sair" : undefined} className={`mt-auto min-h-11 text-app-ink-muted hover:text-app-danger-ink ${compact ? "justify-center" : "justify-start"}`}
            disabled={leaving} onClick={() => void signOut()}>
            <LogOut aria-hidden="true" /><span className={compact ? "sr-only" : ""}>{leaving ? "Saindo…" : "Sair"}</span>
          </Button>
        </nav>
      </aside>

      <header className="sticky top-0 z-40 border-b border-app-line/80 bg-app-canvas/88 backdrop-blur-xl lg:hidden print:hidden">
        <div className="mx-auto px-3 sm:px-6">
          <div className="flex min-h-16 items-center justify-between gap-4">
          <Link href="/organizador" aria-label="ConvitePlus, visão geral" className="flex min-w-0 items-center gap-3 rounded-full pr-1">
            <span className="grid size-10 place-items-center rounded-full bg-app-surface shadow-app-xs">
              <Image src="/images/logoIcon.ico" alt="" width={28} height={28} className="size-7 rounded-lg" />
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block text-[10px] font-semibold tracking-[0.14em] text-app-ink-muted uppercase">ConvitePlus</span>
              <span className="block max-w-48 truncate text-sm font-semibold">{organization}</span>
            </span>
          </Link>
          <CreditBalance count={availableCredits} className="ml-auto" />
          <OrganizerRequestBell />
          <Button type="button" variant="ghost" size="icon" className="shrink-0 md:hidden"
            aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} aria-controls="organizer-navigation"
            onClick={() => setOpen((current) => !current)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
        <nav id="organizer-navigation" aria-label="Navegação do organizador"
          className={`${open ? "flex cp-popover-enter" : "hidden"} -mx-3 max-h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] flex-col gap-1 overflow-y-auto overscroll-contain border-t border-app-line/70 px-3 py-3 sm:-mx-6 sm:px-6 md:mx-0 md:flex md:max-h-none md:flex-row md:items-center md:overflow-visible md:border-t-0 md:px-0 md:py-2`}>
          {items.filter((item) => item.href === "/organizador/ajuda").map(({ href, title, icon: Icon }) => {
            const active = pathname === href || (href !== "/organizador" && pathname.startsWith(href + "/"));
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}
                className={`flex min-h-11 items-center gap-2 rounded-full px-3.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-app-ring ${active ? "bg-app-brand text-app-brand-fg shadow-app-xs" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"}`}>
                <Icon size={16} aria-hidden="true" />{title}
              </Link>
            );
          })}
          <Button type="button" variant="ghost" className="min-h-11 justify-start md:ml-auto"
            disabled={leaving} onClick={() => void signOut()}>
            <LogOut aria-hidden="true" />{leaving ? "Saindo…" : "Sair"}
          </Button>
        </nav>
        </div>
      </header>
      <nav data-dashboard-quick-nav aria-label="Navegação rápida do organizador"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 rounded-[1.5rem] border border-app-line bg-app-surface/95 p-1.5 shadow-app-lg backdrop-blur-xl lg:hidden print:hidden">
        {items.filter((item) => item.href !== "/organizador/ajuda").map(({ href, title, icon: Icon }) => {
          const active = pathname === href || (href !== "/organizador" && pathname.startsWith(href + "/"));
          return (
            <Link key={href} href={href} aria-label={title} aria-current={active ? "page" : undefined}
              className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.1rem] px-1 text-[10px] font-semibold ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}>
              <Icon size={17} aria-hidden="true" /><span className="max-w-full truncate">{title === "Visão geral" ? "Início" : title === "Minha conta" ? "Conta" : title.replace("Meus ", "")}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
