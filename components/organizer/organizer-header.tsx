"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Bell, CalendarDays, CreditCard, LayoutDashboard, LifeBuoy, LogOut, Menu, UserRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

const items = [
  { href: "/organizador", title: "Visão geral", icon: LayoutDashboard },
  { href: "/organizador/eventos", title: "Meus eventos", icon: CalendarDays },
  { href: "/organizador/notificacoes", title: "Notificações", icon: Bell },
  { href: "/organizador/assinatura", title: "Assinatura", icon: CreditCard },
  { href: "/organizador/ajuda", title: "Ajuda", icon: LifeBuoy },
  { href: "/organizador/conta", title: "Minha conta", icon: UserRound },
];

export function OrganizerHeader({ organization }: { organization: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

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
    <header className="border-b border-app-line bg-app-surface print:hidden">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex min-h-16 items-center justify-between gap-4">
          <Link href="/organizador" aria-label="ConvitePlus, visão geral" className="flex min-w-0 items-center gap-3 rounded-app-md">
            <Image src="/images/logo.png" alt="" width={88} height={30} className="h-auto w-22 shrink-0" />
            <span className="truncate border-l border-app-line pl-3 text-sm font-medium">{organization}</span>
          </Link>
          <Button type="button" variant="ghost" size="icon" className="shrink-0 md:hidden"
            aria-label={open ? "Fechar menu" : "Abrir menu"} aria-expanded={open} aria-controls="organizer-navigation"
            onClick={() => setOpen((current) => !current)}>
            {open ? <X /> : <Menu />}
          </Button>
        </div>
        <nav id="organizer-navigation" aria-label="Navegação do organizador"
          className={`${open ? "flex" : "hidden"} flex-col gap-1 pb-3 md:flex md:flex-row md:items-center`}>
          {items.map(({ href, title, icon: Icon }) => {
            const active = pathname === href || (href !== "/organizador" && pathname.startsWith(href + "/"));
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} onClick={() => setOpen(false)}
                className={`flex min-h-11 items-center gap-2 rounded-app-md px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-app-ring ${active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted"}`}>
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
  );
}
