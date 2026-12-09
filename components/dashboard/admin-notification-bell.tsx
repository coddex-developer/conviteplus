"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CheckCheck, Trash2 } from "lucide-react";
import { NoticeIcon } from "@/components/ui/notification-feed";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatEventDate } from "@/lib/date-format";
import { SupportNotices, useSupportNotices } from "@/components/support/support-notices";

type AdminNotification = {
  _id: string;
  guestName: string;
  phone: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
  readAt?: string | null;
  event: {
    _id: string;
    eventName: string;
    dateOfEvent: string;
  };
};

type NotificationsResponse = {
  notifications: AdminNotification[];
  changes: RSVPChangeNotification[];
  changesUnread: number;
  requestsUnread: number;
  pending: number;
  pagination: {
    page: number;
    totalPages: number;
  };
};

type RSVPChangeNotification = {
  _id: string;
  guestName: string;
  phone: string;
  changes: {
    field: "name" | "phone" | "status" | "companionCount" | "childCompanionCount" | "giftReserved" | "giftReleased";
    from: string | number;
    to: string | number;
  }[];
  createdAt: string;
  readAt?: string | null;
  event: {
    _id: string;
    eventName: string;
    dateOfEvent: string;
  };
};

const changeLabels: Record<RSVPChangeNotification["changes"][number]["field"], string> = {
  name: "Nome",
  phone: "Telefone",
  status: "Resposta",
  companionCount: "Acompanhantes",
  childCompanionCount: "Crianças",
  giftReserved: "Presente reservado",
  giftReleased: "Reserva liberada",
};

const responseLabels: Record<string, string> = {
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
  pending: "Pendente",
};

function formatChangeValue(
  field: RSVPChangeNotification["changes"][number]["field"],
  value: string | number,
) {
  return field === "status" ? responseLabels[String(value)] ?? String(value) : value;
}

export function AdminNotificationBell() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [changes, setChanges] = useState<RSVPChangeNotification[]>([]);
  const [changesUnread, setChangesUnread] = useState(0);
  const [requestsUnread, setRequestsUnread] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [open, setOpen] = useState(false);
  const [processingId, setProcessingId] = useState("");
  const [clearing, setClearing] = useState(false);
  const [marking, setMarking] = useState(false);
  const support = useSupportNotices("admin");
  const unread = requestsUnread + changesUnread + support.count;

  const loadNotifications = useCallback(async (requestedPage: number) => {
    const response = await fetch(
      `/api/dashboard/notifications?page=${requestedPage}`,
      { cache: "no-store" },
    );
    const data = (await response.json()) as
      | NotificationsResponse
      | { message?: string };
    if (response.status === 401) {
      router.replace("/admin/entrar");
      return;
    }
    if (
      !response.ok ||
      !("notifications" in data) ||
      !("changes" in data)
    ) {
      throw new Error(
        !("notifications" in data) && data.message
          ? data.message
          : "Não foi possível carregar as notificações.",
      );
    }
    setNotifications(data.notifications);
    setChanges(data.changes);
    setChangesUnread(data.changesUnread);
    setRequestsUnread(data.requestsUnread);
    setPage(data.pagination.page);
    setTotalPages(data.pagination.totalPages);
    return data;
  }, [router]);

  const markRead = useCallback(async (
    requestsToRead: AdminNotification[],
    changesToRead: RSVPChangeNotification[],
  ) => {
    const requestIds = requestsToRead
      .filter((item) => !item.readAt)
      .map((item) => item._id);
    const changeIds = changesToRead
      .filter((change) => !change.readAt)
      .map((change) => change._id);
    if (requestIds.length === 0 && changeIds.length === 0) return;
    try {
      const response = await fetch("/api/dashboard/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestIds, changeIds }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível marcar as notificações.");
      }
      const readAt = new Date().toISOString();
      setNotifications((current) =>
        current.map((item) =>
          requestIds.includes(item._id) ? { ...item, readAt } : item,
        ),
      );
      setChanges((current) =>
        current.map((change) =>
          changeIds.includes(change._id)
            ? { ...change, readAt }
            : change,
        ),
      );
      setRequestsUnread((count) => Math.max(0, count - requestIds.length));
      setChangesUnread((count) => Math.max(0, count - changeIds.length));
    } catch (error) {
      toast.error("Não foi possível atualizar as notificações", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    }
  }, []);

  async function openNotifications() {
    setOpen(true);
    try {
      await loadNotifications(page);
    } catch (error) {
      toast.error("Não foi possível carregar as notificações", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    }
  }

  async function clearNotifications() {
    setClearing(true);
    try {
      const response = await fetch("/api/dashboard/notifications", {
        method: "DELETE",
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível limpar as notificações.");
      }
      setNotifications([]);
      setChanges([]);
      setRequestsUnread(0);
      setChangesUnread(0);
      toast.success("Notificações limpas", {
        description: "O histórico completo continua disponível no painel.",
      });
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
    const update = () => {
      void loadNotifications(page)

        .catch((error: unknown) => {
          console.error("Falha ao atualizar notificações do admin:", error);
        });
    };
    update();
    const interval = window.setInterval(update, 15_000);
    return () => window.clearInterval(interval);
  }, [loadNotifications, page]);

  async function decide(notification: AdminNotification, decision: "approved" | "rejected") {
    setProcessingId(notification._id);
    try {
      const response = await fetch(`/api/dashboard/notifications/${notification._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível decidir o pedido.");
      }
      toast.success(
        decision === "approved" ? "Pedido aprovado" : "Pedido recusado",
        { description: data.message },
      );
      await loadNotifications(page);
    } catch (error) {
      toast.error("Não foi possível atualizar o pedido", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setProcessingId("");
    }
  }

  return (
    <>
      <Button
        aria-label={`Notificações${unread ? `, ${unread} não lidas` : ""}`}
        className="relative size-10"
        onClick={() => { support.refresh(); void openNotifications(); }}
        size="icon"
        variant="outline"
      >
        <svg aria-hidden="true" className="size-5" fill="none" viewBox="0 0 24 24">
          <path
            d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.7"
          />
        </svg>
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
              Acompanhe os chamados de suporte e a atividade dos seus eventos.
            </DialogDescription>
          </DialogHeader>

          <SupportNotices role="admin" notices={support.notices} onOpen={() => setOpen(false)} />

          <div className="flex flex-wrap justify-between gap-2">
            <Link
              className="inline-flex min-h-9 items-center rounded-lg px-3 text-sm font-semibold text-primary transition hover:bg-primary/5"
              href="/admin/notificacoes"
              onClick={() => setOpen(false)}
            >
              Ver histórico completo
            </Link>
            <Button size="sm" variant="outline" disabled={marking || ![...notifications, ...changes].some(item => !item.readAt)} onClick={() => { setMarking(true); void markRead(notifications, changes).finally(() => setMarking(false)); }}><CheckCheck aria-hidden="true" className="mr-2 size-4" />{marking ? "Atualizando..." : "Marcar exibidas como lidas"}</Button>
            <Button
              disabled={clearing || (notifications.length === 0 && changes.length === 0)}
              onClick={() => { if (window.confirm("Limpar os avisos de eventos do sino? O histórico continuará disponível.")) void clearNotifications(); }}
              size="sm"
              variant="outline"
            >
              <Trash2 aria-hidden="true" className="mr-2 size-4" />
              {clearing ? "Limpando..." : "Limpar avisos de eventos"}
            </Button>
          </div>

          <div className="space-y-3">
            {notifications.length === 0 && changes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Nenhum pedido recebido ainda.
              </p>
            ) : notifications.length > 0 ? (
              <>
                <h3 className="text-sm font-semibold">Pedidos de participação</h3>
                {notifications.map((notification) => (
                  <article
                    className={`rounded-xl border p-4 ${
                      notification.readAt
                        ? "border-border/70"
                        : "border-primary/30 bg-primary/[0.03]"
                    }`}
                    key={`request-${notification._id}`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3"><NoticeIcon tone={notification.status === "approved" ? "success" : notification.status === "rejected" ? "warning" : "request"} /><div className="min-w-0">
                        <Link
                          className="font-semibold hover:text-primary hover:underline"
                          href={`/admin/notificacoes/historico/request/${notification._id}`}
                          onClick={() => setOpen(false)}
                        >
                          {notification.guestName}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {notification.phone}
                        </p>
                        <p className="mt-2 text-sm">
                          {notification.event.eventName}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatEventDate(notification.event.dateOfEvent)}
                        </p>
                        {!notification.readAt && <p className="mt-1 text-xs font-medium text-primary">Não lida</p>}
                      </div></div>
                      <span
                        className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${
                          notification.status === "pending"
                            ? "bg-app-warning/10 text-app-warning-ink"
                            : notification.status === "approved"
                              ? "bg-app-success/10 text-app-success-ink"
                              : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {notification.status === "pending"
                          ? "Pendente"
                          : notification.status === "approved"
                            ? "Aprovado"
                            : "Recusado"}
                      </span>
                    </div>
                    {notification.status === "pending" ? (
                      <div className="mt-4 flex flex-wrap justify-end gap-2">
                        <Button
                          disabled={processingId === notification._id}
                          onClick={() => void decide(notification, "rejected")}
                          size="sm"
                          variant="outline"
                        >
                          Recusar
                        </Button>
                        <Button
                          disabled={processingId === notification._id}
                          onClick={() => void decide(notification, "approved")}
                          size="sm"
                        >
                          {processingId === notification._id
                            ? "Salvando..."
                            : "Aprovar"}
                        </Button>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-muted-foreground">
                        Pedido já analisado.
                      </p>
                    )}
                  </article>
                ))}
              </>
            ) : null}
            {changes.length > 0 && (
              <section className="space-y-3">
                <h3 className="pt-3 text-sm font-semibold">Alterações nas respostas</h3>
                {changes.map((change) => (
                  <article
                    className={`rounded-xl border p-4 ${
                      change.readAt
                        ? "border-border/70"
                        : "border-primary/30 bg-primary/[0.03]"
                    }`}
                    key={`change-${change._id}`}
                  >
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex min-w-0 items-start gap-3"><NoticeIcon tone="activity" /><div className="min-w-0">
                        <Link
                          className="font-semibold hover:text-primary hover:underline"
                          href={`/admin/notificacoes/historico/change/${change._id}`}
                          onClick={() => setOpen(false)}
                        >
                          {change.guestName}
                        </Link>
                        <p className="text-xs text-muted-foreground">{change.phone}</p>
                        <p className="mt-2 text-sm">{change.event.eventName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatEventDate(change.event.dateOfEvent)}
                        </p>
                        {!change.readAt && <p className="mt-1 text-xs font-medium text-primary">Não lida</p>}
                      </div></div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(change.createdAt).toLocaleString("pt-BR")}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-sm">
                      {change.changes.map((item) => (
                        <li key={item.field}>
                          <span className="font-medium">{changeLabels[item.field]}:</span>{" "}
                          <span className="text-muted-foreground">
                            {formatChangeValue(item.field, item.from)} →{" "}
                            {formatChangeValue(item.field, item.to)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </section>
            )}
          </div>

          {totalPages > 1 && (
            <DialogFooter className="flex-row items-center justify-between">
              <Button
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                size="sm"
                variant="outline"
              >
                Anterior
              </Button>
              <span className="text-xs text-muted-foreground">
                Página {page} de {totalPages}
              </span>
              <Button
                disabled={page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
                size="sm"
                variant="outline"
              >
                Próxima
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
