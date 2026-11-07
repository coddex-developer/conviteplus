"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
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

type AdminNotification = {
  _id: string;
  guestName: string;
  phone: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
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
    field: "name" | "phone" | "companionCount";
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
  companionCount: "Acompanhantes",
};

export function AdminNotificationBell() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [changes, setChanges] = useState<RSVPChangeNotification[]>([]);
  const [changesUnread, setChangesUnread] = useState(0);
  const [pending, setPending] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [open, setOpen] = useState(false);
  const [processingId, setProcessingId] = useState("");

  const loadNotifications = useCallback(async (requestedPage: number) => {
    const response = await fetch(
      `/api/dashboard/notifications?page=${requestedPage}`,
      { cache: "no-store" },
    );
    const data = (await response.json()) as
      | NotificationsResponse
      | { message?: string };
    if (response.status === 401) {
      router.replace("/login");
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
    setPending(data.pending);
    setPage(data.pagination.page);
    setTotalPages(data.pagination.totalPages);
  }, [router]);

  async function openNotifications() {
    setOpen(true);
    const unreadIds = changes
      .filter((change) => !change.readAt)
      .map((change) => change._id);
    if (unreadIds.length === 0) return;
    try {
      const response = await fetch("/api/dashboard/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: unreadIds }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível marcar as notificações.");
      }
      setChanges((current) =>
        current.map((change) =>
          unreadIds.includes(change._id)
            ? { ...change, readAt: new Date().toISOString() }
            : change,
        ),
      );
      setChangesUnread((count) => Math.max(0, count - unreadIds.length));
    } catch (error) {
      toast.error("Não foi possível atualizar as notificações", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    }
  }

  useEffect(() => {
    const update = () => {
      void loadNotifications(page).catch((error: unknown) => {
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
        aria-label={`Notificações${pending + changesUnread ? `, ${pending + changesUnread} não lidas` : ""}`}
        className="relative size-10"
        onClick={() => void openNotifications()}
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
        {pending + changesUnread > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-5 font-bold text-primary-foreground">
            {pending + changesUnread > 99 ? "99+" : pending + changesUnread}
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
              Pedidos de participação
            </DialogTitle>
            <DialogDescription>
              Acompanhe os pedidos de participação e as alterações feitas pelos convidados.
            </DialogDescription>
          </DialogHeader>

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
                    className="rounded-xl border border-border/70 p-4"
                    key={`request-${notification._id}`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="font-semibold">{notification.guestName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {notification.phone}
                        </p>
                        <p className="mt-2 text-sm">
                          {notification.event.eventName}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatEventDate(notification.event.dateOfEvent)}
                        </p>
                      </div>
                      <span
                        className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${
                          notification.status === "pending"
                            ? "bg-amber-500/10 text-amber-800"
                            : notification.status === "approved"
                              ? "bg-emerald-500/10 text-emerald-800"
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
                      <div>
                        <p className="font-semibold">{change.guestName}</p>
                        <p className="text-xs text-muted-foreground">{change.phone}</p>
                        <p className="mt-2 text-sm">{change.event.eventName}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatEventDate(change.event.dateOfEvent)}
                        </p>
                      </div>
                      <span className="text-xs text-muted-foreground">
                        {new Date(change.createdAt).toLocaleString("pt-BR")}
                      </span>
                    </div>
                    <ul className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-sm">
                      {change.changes.map((item) => (
                        <li key={item.field}>
                          <span className="font-medium">{changeLabels[item.field]}:</span>{" "}
                          <span className="text-muted-foreground">
                            {item.from} → {item.to}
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
