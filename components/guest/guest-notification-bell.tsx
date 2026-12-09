"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bell, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { formatEventDate } from "@/lib/date-format";
import { SupportNotices, useSupportNotices } from "@/components/support/support-notices";
import { Button } from "@/components/ui/button";
import { PageSpinner } from "@/components/ui/page-spinner";
import { groupNotices, NoticeDay, NoticeEmpty, NoticeRow } from "@/components/ui/notification-feed";

const isUnread = (item: GuestNotification) => item.status !== "pending" && !item.readAt;
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type GuestNotification = {
  _id: string;
  kind?: "participation" | "rsvp";
  status: "pending" | "approved" | "rejected" | "confirmed" | "maybe" | "declined";
  updatedAt: string;
  readAt?: string | null;
  event: {
    _id: string;
    eventName: string;
    dateOfEvent?: string;
    deadlinePassed?: boolean;
    published: boolean;
  };
};

type NotificationsResponse = {
  notifications: GuestNotification[];
  unreadCount: number;
};

const statusLabels: Record<GuestNotification["status"], string> = {
  pending: "Aguardando resposta",
  approved: "Pedido aprovado",
  rejected: "Pedido não aprovado",
  confirmed: "Presença confirmada",
  maybe: "Resposta registrada: talvez",
  declined: "Resposta registrada: não vou",
};

export function GuestNotificationBell({ fullPage = false }: { fullPage?: boolean } = {}) {
  const router = useRouter();
  const [notifications, setNotifications] = useState<GuestNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [marking, setMarking] = useState(false);
  const [clearing, setClearing] = useState(false);
  const support = useSupportNotices("guest");
  const unread = unreadCount + support.count;
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const revision = useRef(0);
  const invalidateNotifications = useCallback(() => { revision.current++; }, []);

  const loadNotifications = useCallback(async () => {
    const sequence = ++revision.current;
    const response = await fetch("/api/guest/notifications", {
      cache: "no-store",
    });
    const data = (await response.json()) as
      | NotificationsResponse
      | { message?: string };
    if (response.status === 401) {
      router.replace("/convidado/entrar?next=%2Fconvidado");
      return;
    }
    if (
      !response.ok ||
      !("notifications" in data) ||
      !("unreadCount" in data)
    ) {
      throw new Error(
        !("notifications" in data) && data.message
          ? data.message
          : "Não foi possível carregar suas notificações.",
      );
    }
    if (sequence !== revision.current) return;
    setNotifications(data.notifications);
    setUnreadCount(data.unreadCount);
    setLoadError("");
    return data;
  }, [router]);

  async function markVisibleRead() {
    setMarking(true);
    try {
      const data = await loadNotifications();
      if (!data) return;
      const unreadIds = data.notifications
        .filter(
          (notification) =>
            notification.status !== "pending" && !notification.readAt,
        )
        .map((notification) => notification._id);
      if (unreadIds.length === 0) return;
      const response = await fetch("/api/guest/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: unreadIds }),
      });
      const patchData = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(patchData.message ?? "Não foi possível marcar como lidas.");
      }
      window.dispatchEvent(new Event("guest-notifications-changed"));
      await loadNotifications();
    } catch (error) {
      toast.error("Não foi possível atualizar as notificações", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setMarking(false);
    }
  }

  async function clearNotifications() {
    setClearing(true);
    try {
      const response = await fetch("/api/guest/notifications", {
        method: "DELETE",
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível limpar as notificações.");
      }
      window.dispatchEvent(new Event("guest-notifications-changed"));
      await loadNotifications();
      toast.success("Notificações limpas");
    } catch (error) {
      toast.error("Não foi possível limpar as notificações", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setClearing(false);
    }
  }

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      void loadNotifications().catch((error: unknown) => {
        setLoadError(error instanceof Error ? error.message : "Tente novamente.");
        toast.error("Não foi possível carregar suas notificações", {
          description:
            error instanceof Error ? error.message : "Tente novamente.",
        });
      }).finally(() => setLoading(false));
    }, 0);
    const refresh = () => {
      if (document.hidden) return;
      void loadNotifications().catch(() => setLoadError("Não foi possível atualizar agora. As informações abaixo podem estar desatualizadas."));
    };
    const interval = window.setInterval(refresh, 15_000);
    window.addEventListener("focus", refresh);
    window.addEventListener("guest-notifications-changed", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("guest-notifications-changed", refresh);
      document.removeEventListener("visibilitychange", refresh);
      invalidateNotifications();
    };
  }, [loadNotifications, invalidateNotifications]);

  const visible = notifications.filter(item => filter === "all" || isUnread(item));
  const activity = (
    <>
    {loadError && <div role="alert" className="mb-4 space-y-2 rounded-xl border border-app-warning bg-app-warning-soft p-4 text-sm text-app-warning-ink"><p>{loadError}</p><Button type="button" variant="outline" onClick={() => void loadNotifications().catch(() => setLoadError("Ainda não foi possível atualizar. Tente novamente em instantes."))}>Tentar novamente</Button></div>}
    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
      <div role="group" aria-label="Filtrar notificações" className="flex gap-2">
        <Button size="sm" variant={filter === "all" ? "secondary" : "ghost"} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>Todas</Button>
        <Button size="sm" variant={filter === "unread" ? "secondary" : "ghost"} aria-pressed={filter === "unread"} onClick={() => setFilter("unread")}>Não lidas ({unreadCount})</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={marking || !notifications.some(isUnread)} size="sm" variant="outline" onClick={() => void markVisibleRead()}>{marking ? "Atualizando..." : "Marcar exibidas como lidas"}</Button>
        <Button disabled={clearing || notifications.length === 0} onClick={() => { if (window.confirm("Limpar as notificações de eventos? Seus convites continuam disponíveis.")) void clearNotifications(); }} size="sm" variant="ghost">
          <Trash2 aria-hidden="true" className="mr-2 size-4" />{clearing ? "Limpando..." : "Limpar"}
        </Button>
      </div>
    </div>
    <div className="space-y-4">
      {loading ? <PageSpinner mode="section" label="Carregando notificações" /> : visible.length === 0 ? <NoticeEmpty description="Seus convites e ingressos continuam disponíveis nas respectivas áreas." /> : groupNotices(visible, item => item.updatedAt).map(group => (
        <NoticeDay key={group.key} date={group.date}>
          {group.items.map(notification => (
            <NoticeRow key={notification._id} tone={notification.status === "pending" ? "request" : notification.status === "approved" || notification.status === "confirmed" ? "success" : notification.status === "rejected" || notification.status === "declined" ? "warning" : "activity"} title={statusLabels[notification.status]} description={notification.event.eventName} date={notification.updatedAt} unread={isUnread(notification)}>
              <p className="text-xs text-muted-foreground">{notification.event.deadlinePassed ? "Prazo encerrado" : notification.event.dateOfEvent ? formatEventDate(notification.event.dateOfEvent) : ""}</p>
              {(notification.status === "approved" || notification.event.published) && <Link className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-primary hover:underline" href={notification.status === "approved" ? `/convidado/convites/${notification.event._id}` : `/e/${notification.event._id}`} onClick={() => setOpen(false)}>Ver evento <ExternalLink aria-hidden="true" className="size-3.5" /></Link>}
            </NoticeRow>
          ))}
        </NoticeDay>
      ))}
    </div>
    </>
  );
  if (fullPage) return <><SupportNotices role="guest" notices={support.notices} onOpen={() => {}} />{activity}</>;

  return (
    <>
      <Button
        aria-label={`Notificações${unread ? `, ${unread} não lidas` : ""}`}
        className="relative size-10"
        onClick={() => { support.refresh(); setOpen(true); void loadNotifications().catch(() => setLoadError("Não foi possível atualizar as notificações.")); }}
        size="icon"
        variant="outline"
      >
        <Bell aria-hidden="true" className="size-5" />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-5 font-bold text-primary-foreground">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </Button>

      <Dialog onOpenChange={setOpen} open={open}>
        <DialogContent className="max-h-[min(90dvh,48rem)] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Atividade
            </p>
            <DialogTitle className="font-heading text-2xl font-semibold">
              Notificações
            </DialogTitle>
            <DialogDescription>
              Acompanhe suas confirmações, pedidos de participação e mensagens de suporte.
            </DialogDescription>
          </DialogHeader>

          <SupportNotices role="guest" notices={support.notices} onOpen={() => setOpen(false)} />
          {activity}
          <Link href="/convidado/notificacoes" onClick={() => setOpen(false)} className="text-center text-sm font-semibold text-primary hover:underline">Ver central completa</Link>
        </DialogContent>
      </Dialog>
    </>
  );
}
