"use client";

import Link from "next/link";
import { Bell, MessageCircle } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSupportUpdates } from "@/components/support/use-support-updates";
import { supportPath, type SupportNotice, type SupportRole } from "@/lib/support-display";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

export function useSupportNotices(role: SupportRole) {
  const [data, setData] = useState<{ count: number; notices: SupportNotice[] }>({ count: 0, notices: [] });
  const sequence = useRef(0);
  const refresh = useCallback(() => {
    const revision = ++sequence.current;
    void fetch(`/api/atendimento/notificacoes?role=${role}`, { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const next = await response.json();
        if (revision === sequence.current) setData(next);
      })
      .catch(() => {});
  }, [role]);
  useSupportUpdates(role, refresh, 15_000);
  return { ...data, refresh };
}

export function SupportNotices({ role, notices, onOpen }: {
  role: SupportRole;
  notices: SupportNotice[];
  onOpen: () => void;
}) {
  if (!notices.length) return null;
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><MessageCircle aria-hidden="true" className="size-4 text-app-brand-ink" /> Suporte</h3>
      {notices.map((notice) => (
        <Link key={notice.id} href={supportPath(role, notice.id)} onClick={onOpen}
          className="block rounded-app-xl border border-app-brand/20 bg-app-brand-soft/40 p-3.5 transition hover:border-app-brand/50">
          <span className="block text-sm font-semibold break-words text-app-ink">{notice.title}</span>
          <span className="mt-1 block text-sm break-words text-app-ink-muted">{notice.subject}</span>
          <span className="mt-2 flex flex-wrap items-baseline justify-between gap-1 text-xs">
            <time dateTime={notice.at} className="text-app-ink-muted">{formatDateTimeInTimeZone(notice.at)}</time>
            <span className="font-semibold text-app-brand-ink">Abrir conversa</span>
          </span>
        </Link>
      ))}
    </section>
  );
}

export function OrganizerSupportBell({ className }: { className?: string }) {
  const { count, notices, refresh } = useSupportNotices("organizer");
  const [open, setOpen] = useState(false);
  return (
    <div className={className}>
      <Button type="button" size="icon" variant="outline" className="relative"
        aria-label={`Notificações de suporte${count ? `, ${count} não lidas` : ""}`}
        onClick={() => { refresh(); setOpen(true); }}>
        <Bell aria-hidden="true" className="size-5" />
        {count > 0 && <span className="absolute -top-1 -right-1 min-w-5 rounded-full bg-app-brand px-1 text-[10px] leading-5 font-bold text-app-brand-fg">{count > 99 ? "99+" : count}</span>}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Notificações de suporte</DialogTitle>
            <DialogDescription>Acompanhe as respostas nos seus chamados.</DialogDescription>
          </DialogHeader>
          {notices.length ? <SupportNotices role="organizer" notices={notices} onOpen={() => setOpen(false)} /> :
            <p className="rounded-app-xl border border-dashed border-app-line p-4 text-sm text-app-ink-muted">Nenhuma nova mensagem de suporte.</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
