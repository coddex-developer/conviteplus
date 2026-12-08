"use client";

import { ThemePicker } from "@/components/ui/app-theme";

import { ControlButton } from "@/components/ui/controls";
import { BrandLogo } from "@/components/brand-logo";
import { CreditOdometer } from "@/components/organizer/credit-odometer";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CreditCard, Crown, LayoutDashboard, LifeBuoy, LogOut, Settings, Ticket, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { OrganizerRequestBell } from "@/components/organizer/organizer-request-bell";

const items = [
  { href: "/organizador", title: "Visão geral", icon: LayoutDashboard },
  { href: "/organizador/eventos", title: "Meus eventos", icon: CalendarDays },
  { href: "/organizador/assinatura", title: "Benefícios", icon: CreditCard },
  { href: "/organizador/assinatura/ofertas", title: "Contratar", icon: Crown },
  { href: "/organizador/assinatura/pagamentos", title: "Ver pagamentos", icon: Wallet },
  { href: "/organizador/ajuda", title: "Ajuda", icon: LifeBuoy },
  { href: "/organizador/conta", title: "Ajustes", icon: Settings },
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

export function OrganizerHeader({ organization, availableCredits, profile, activePlan }: { organization: string; availableCredits: number; profile: { name: string; email: string; picture: string | null }; activePlan: string | null }) {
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

  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join("") || "O";
  const avatar = (size: string) => <span className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full bg-app-brand-soft font-semibold text-app-brand-ink ${size}`}>{profile.picture ? <Image src={profile.picture} alt="" fill unoptimized sizes="64px" className="object-cover" referrerPolicy="no-referrer" /> : initials}</span>;
  const hasCredits = availableCredits > 0;
  const showCreditBadge = !activePlan && hasCredits;
  const planBadge = activePlan ? <Link href="/organizador/assinatura" onClick={() => setOpen(false)} title={activePlan + " · plano em uso"} className="inline-flex max-w-full min-w-0 items-center gap-1 rounded-full bg-app-success-soft px-2 py-1 text-[10px] font-semibold text-app-success-ink"><Crown className="size-3 shrink-0" /><span className="truncate">{activePlan}</span></Link> : null;

  return (
    <>
      <aside className={`sticky top-3 ml-3 hidden h-[calc(100vh-1.5rem)] shrink-0 flex-col rounded-[1.75rem] border border-app-line bg-app-surface-muted/75 transition-[width] lg:flex print:hidden ${compact ? "w-20" : "w-64"}`}>
        <div className="flex h-20 items-center gap-2 border-b border-app-line px-4">
          <Link href="/organizador" aria-label="ConvitePlus, visão geral" className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-app-brand-soft">
              <BrandLogo icon alt="" width={30} height={30} className="size-8 rounded-xl" />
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
        {!compact && (activePlan || hasCredits) && <div className="mx-4 mt-3 flex min-w-0 flex-wrap items-center gap-2">{planBadge}{showCreditBadge && <CreditBalance count={availableCredits} />}</div>}
        {compact && <div className="mx-auto mt-3 grid justify-items-center gap-2"><OrganizerRequestBell />{activePlan && <Link href="/organizador/assinatura" aria-label={"Plano ativo: " + activePlan} title={activePlan} className="grid size-9 place-items-center rounded-full bg-app-success-soft text-app-success-ink"><Crown className="size-5" /></Link>}{showCreditBadge && <Link href="/organizador/assinatura" aria-label={`${availableCredits} créditos disponíveis`} title={`${availableCredits} créditos disponíveis`} className="grid min-h-10 min-w-10 place-items-center rounded-xl bg-app-brand-soft px-1 py-1 text-xs font-semibold text-app-brand-ink"><Ticket className="size-4" /><CreditOdometer value={availableCredits} /></Link>}</div>}
        <nav aria-label="Navegação do organizador" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-5 cp-scrollbar">
          {items.map(({ href, title, icon: Icon }) => {
            const active = pathname === href || (href !== "/organizador" && pathname.startsWith(href + "/") && !items.some(item => item.href !== href && item.href.startsWith(href + "/") && (pathname === item.href || pathname.startsWith(item.href + "/"))));
            return <Link key={href} href={href} aria-current={active ? "page" : undefined}
              title={compact ? title : undefined}
              className={`flex min-h-11 items-center rounded-full px-3.5 text-sm font-medium transition ${compact ? "justify-center" : "gap-3"} ${active ? "bg-app-brand text-app-brand-fg shadow-app-xs" : "text-app-ink-muted hover:bg-app-surface-muted hover:text-app-ink"}`}>
              <Icon size={18} aria-hidden="true" /><span className={compact ? "sr-only" : ""}>{title}</span>
            </Link>;
          })}
          <ControlButton type="button" onClick={() => setOpen(true)} className={`mt-auto flex min-h-12 items-center gap-2 rounded-app-xl border border-app-line bg-app-surface p-2 text-left hover:border-app-brand/40 focus-visible:ring-2 focus-visible:ring-app-ring ${compact ? "justify-center" : ""}`} aria-label="Abrir menu de perfil" aria-haspopup="dialog" aria-expanded={open}>
            {avatar("size-9 text-xs")}
            {!compact && <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{profile.name}</span><span className="block truncate text-xs text-app-ink-muted">{activePlan || "Minha conta"}</span></span>}
            {!compact && <ChevronDown className={`size-4 shrink-0 text-app-ink-muted motion-safe:transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />}
          </ControlButton>
        </nav>
      </aside>

      <header className="sticky top-0 z-40 border-b border-app-line/80 bg-app-canvas/88 backdrop-blur-xl lg:hidden print:hidden">
        <div className="mx-auto px-3 sm:px-6">
          <div className="flex min-h-16 items-center justify-between gap-2 sm:gap-4">
          <Link href="/organizador" aria-label="ConvitePlus, visão geral" className="flex min-w-0 items-center gap-3 rounded-full pr-1">
            <span className="grid size-10 place-items-center rounded-full bg-app-surface shadow-app-xs">
              <BrandLogo icon alt="" width={28} height={28} className="size-7 rounded-lg" />
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block text-[10px] font-semibold tracking-[0.14em] text-app-ink-muted uppercase">ConvitePlus</span>
              <span className="block max-w-48 truncate text-sm font-semibold">{organization}</span>
            </span>
          </Link>
          <div className="ml-auto flex min-w-0 max-w-[52%] items-center justify-end gap-1">{planBadge}{showCreditBadge && <CreditBalance count={availableCredits} />}</div>
          <OrganizerRequestBell />
          <ControlButton type="button" className="flex min-h-11 shrink-0 items-center gap-0.5 rounded-full border border-app-line bg-app-surface p-0.5 pr-1.5 hover:border-app-brand/40 focus-visible:ring-2 focus-visible:ring-app-ring" aria-label="Abrir menu de perfil" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>{avatar("size-9 text-sm")}<ChevronDown aria-hidden="true" className={`size-3.5 text-app-ink-muted motion-safe:transition-transform ${open ? "rotate-180" : ""}`} /></ControlButton>
        </div>
        </div>
      </header>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Seu perfil</DialogTitle><DialogDescription>Gerencie sua experiência no ConvitePlus.</DialogDescription></DialogHeader>
          <ThemePicker/>
          <div className="flex items-center gap-3 rounded-[1.25rem] bg-app-surface-muted p-4">
            {avatar("size-14 text-lg")}
            <div className="min-w-0 flex-1"><p className="break-words font-heading text-lg font-semibold">{profile.name}</p><p className="break-all text-xs text-app-ink-muted">{profile.email}</p></div>
          </div>
          {(activePlan || hasCredits) && <div className={`grid min-w-0 gap-2 ${activePlan && hasCredits ? "grid-cols-2" : "grid-cols-1"}`}>
            {activePlan && <Link href="/organizador/assinatura" onClick={() => setOpen(false)} className="flex min-w-0 flex-col gap-1 rounded-app-xl border border-app-line bg-app-surface p-3 hover:border-app-brand/40"><Crown aria-hidden="true" className={`size-5 ${activePlan ? "text-app-success-ink" : "text-app-ink-muted"}`} /><span className="text-xs text-app-ink-muted">Plano mensal</span><strong className="break-words text-sm leading-tight">{activePlan}</strong><span className={`text-xs ${activePlan ? "text-app-success-ink" : "text-app-ink-muted"}`}>Ativo · em uso</span></Link>}
            {hasCredits && <Link href="/organizador/assinatura" onClick={() => setOpen(false)} className="flex min-w-0 flex-col gap-1 rounded-app-xl border border-app-line bg-app-surface p-3 hover:border-app-brand/40"><Ticket aria-hidden="true" className="size-5 text-app-brand-ink" /><span className="text-xs text-app-ink-muted">Créditos avulsos</span><strong className="font-heading text-xl leading-tight tabular-nums"><CreditOdometer value={availableCredits} /></strong><span className="text-xs text-app-ink-muted">{activePlan ? "Preservados" : "Disponíveis"}</span></Link>}
          </div>}
          <div className="divide-y divide-app-line">
            {[
              { href: "/organizador/conta", title: "Ajustes da conta", icon: Settings },
              { href: "/organizador/assinatura/ofertas", title: "Contratar planos ou créditos", icon: Crown },
              { href: "/organizador/assinatura/pagamentos", title: "Ver pagamentos", icon: Wallet },
              { href: "/organizador/ajuda", title: "Ajuda e suporte", icon: LifeBuoy },
            ].map(({ href, title, icon: Icon }) => <Link key={href} href={href} onClick={() => setOpen(false)} className="flex min-h-12 items-center gap-3 py-3 text-sm font-medium hover:text-app-brand-ink"><Icon className="size-5 text-app-ink-muted" />{title}<ChevronRight className="ml-auto size-4 text-app-ink-muted" /></Link>)}
          </div>
          <Button type="button" variant="outline" disabled={leaving} onClick={() => void signOut()}><LogOut />{leaving ? "Saindo…" : "Sair da conta"}</Button>
        </DialogContent>
      </Dialog>
      <nav data-dashboard-quick-nav aria-label="Navegação rápida do organizador"
        className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 grid grid-cols-4 rounded-[1.5rem] border border-app-line bg-app-surface/95 p-1.5 shadow-app-lg backdrop-blur-xl lg:hidden print:hidden">
        {items.filter((item) => item.href !== "/organizador/ajuda" && item.href !== "/organizador/assinatura/pagamentos" && item.href !== "/organizador/assinatura/ofertas").map(({ href, title, icon: Icon }) => {
          const active = pathname === href || (href !== "/organizador" && pathname.startsWith(href + "/"));
          return (
            <Link key={href} href={href} aria-label={title} aria-current={active ? "page" : undefined}
              className={`group flex min-h-14 flex-col items-center justify-center gap-1 rounded-[1.1rem] px-1 text-[10px] font-semibold motion-safe:transition-colors ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted"}`}>
              <span key={`${href}:${active}`} className={`grid place-items-center motion-safe:transition-transform motion-safe:group-active:scale-90 ${active ? "motion-safe:animate-[cp-scale-in_240ms_ease-out_both]" : ""}`}><Icon size={19} aria-hidden="true" className={`motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-active:rotate-12 ${active ? href === "/organizador/conta" ? "motion-safe:rotate-[20deg]" : "motion-safe:-rotate-6" : ""}`} /></span><span className="max-w-full truncate">{title === "Visão geral" ? "Início" : title.replace("Meus ", "")}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
