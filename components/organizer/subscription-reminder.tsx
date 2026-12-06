"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Crown } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button, buttonVariants } from "@/components/ui/button";

export function SubscriptionReminder({ organizationId, planName, expiresAt, status, recurring, hasCredits = false }: {
  organizationId: string; planName: string | null; expiresAt: string | null; status: string; recurring: boolean; hasCredits?: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (pathname !== "/organizador" || !planName || !expiresAt) { setOpen(false); return; }
      const remaining = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86400000);
      const urgent = status === "past_due" || status === "expired" || (status === "active" || status === "cancellation_scheduled") && remaining <= 7 && remaining >= 0;
      if (!urgent) { setOpen(false); return; }
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const key = "conviteplus:renewal:" + organizationId;
      const value = [day, expiresAt, status].join(":");
      try { if (localStorage.getItem(key) === value) return; localStorage.setItem(key, value); } catch { /* private browsing */ }
      setDays(Math.max(0, remaining));
      setOpen(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [organizationId, planName, expiresAt, status, pathname]);
  const expired = status === "expired";
  const pastDue = status === "past_due";
  const title = pastDue ? "Seu plano precisa de atenção" : expired ? "Seus benefícios premium estão em espera" : "Seu plano está perto de vencer";
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent className="sm:max-w-md">
      <div className="rounded-[1.25rem] bg-app-brand-soft p-5 text-app-brand-ink"><Crown className="mb-3 size-8" /><p className="text-xs font-semibold uppercase tracking-widest">ConvitePlus · {planName}</p><p className="mt-2 font-heading text-xl font-semibold">{title}</p></div>
      <DialogTitle>{pastDue ? "Regularize sua assinatura" : expired ? "Volte a celebrar com o Premium" : days === 0 ? "Sua cobertura termina hoje" : "Faltam " + days + " dia(s) para o vencimento"}</DialogTitle>
      <DialogDescription>{pastDue ? "Confira a cobrança pendente e regularize o pagamento." : expired ? "Escolha um plano para recuperar os benefícios da assinatura." : recurring ? "Sua renovação recorrente está prevista. Confira a cobrança para evitar interrupções." : "Confira a validade e as opções de renovação."+(hasCredits ? " Seus créditos avulsos permanecem guardados enquanto a assinatura estiver ativa." : "")}</DialogDescription>
      {expiresAt && <p className="flex items-center gap-2 text-sm"><CalendarDays className="size-4" /> Cobertura até {new Intl.DateTimeFormat("pt-BR", {dateStyle:"short", timeZone:"America/Sao_Paulo"}).format(new Date(expiresAt))}</p>}
      <Link onClick={() => setOpen(false)} href={pastDue || recurring && !expired ? "/organizador/assinatura/pagamentos" : expired ? "/organizador/assinatura/ofertas?tipo=mensal" : "/organizador/assinatura"} className={buttonVariants({className:"w-full"})}>{pastDue || recurring && !expired ? "Consultar pagamentos" : expired ? "Renovar meu plano" : "Ver opções de renovação"}</Link>
      <Button variant="ghost" onClick={() => setOpen(false)}>Agora não</Button>
    </DialogContent>
  </Dialog>;
}
