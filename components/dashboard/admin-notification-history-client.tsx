"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Bell, Check, Clock3, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatEventDate } from "@/lib/date-format";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";

type HistoryNotification = {
  _id: string;
  type: "request" | "change";
  guestName: string;
  phone: string;
  status: "pending" | "approved" | "rejected" | null;
  changes: {
    field: "name" | "phone" | "status" | "companionCount" | "childCompanionCount" | "giftReserved" | "giftReleased";
    from: string | number;
    to: string | number;
  }[];
  createdAt: string;
  readAt: string | null;
  dismissedAt: string | null;
  event: { _id: string; eventName: string; dateOfEvent: string };
};

const fieldLabels: Record<HistoryNotification["changes"][number]["field"], string> = {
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
  field: HistoryNotification["changes"][number]["field"],
  value: string | number,
) {
  return field === "status" ? responseLabels[String(value)] ?? String(value) : value;
}

export function AdminNotificationHistoryClient() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<HistoryNotification[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const response = await fetch(`/api/dashboard/notifications/history?page=${page}`, {
      cache: "no-store",
    });
    const data = (await response.json()) as
      | {
          notifications: HistoryNotification[];
          pagination: { totalPages: number };
        }
      | { message?: string };
    if (response.status === 401) {
      router.replace("/admin/entrar");
      return;
    }
    if (!response.ok || !("notifications" in data)) {
      throw new Error(
        !("notifications" in data) && data.message
          ? data.message
          : "Não foi possível carregar o histórico.",
      );
    }
    setNotifications(data.notifications);
    setTotalPages(data.pagination.totalPages);
  }, [page, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
        .catch((error: unknown) => {
          toast.error("Não foi possível carregar o histórico", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <main className="min-h-[calc(100vh-72px)] bg-app-canvas">
      <div className="mx-auto w-full max-w-5xl px-4 pt-8 pb-14 sm:px-6 sm:pt-10">
        <Link
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"
          href="/admin"
        >
          <ArrowLeft className="size-4" />
          Painel administrativo
        </Link>
        <div className="mb-7">
          <PageHeader eyebrow="Atividade" title="Histórico de notificações" description="Consulte pedidos e alterações enviados pelos convidados, inclusive notificações já limpas do sino." />
            <Link
              className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
              href="/admin/notificacoes/emails"
            >
              <Mail className="size-4" />
              Ver e-mails automáticos enviados
            </Link>
        </div>

        <section className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm">
          {loading ? (
            <PageSpinner mode="section" label="Carregando histórico" />
          ) : notifications.length === 0 ? (
            <div className="p-12 text-center">
              <Bell className="mx-auto size-8 text-muted-foreground/50" />
              <p className="mt-3 font-semibold">Nenhuma notificação registrada</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Os próximos pedidos e alterações aparecerão aqui.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/70">
              {notifications.map((notification) => (
                <Link
                  className="flex flex-col gap-3 p-4 transition hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-primary sm:flex-row sm:items-center sm:justify-between sm:p-5"
                  href={`/admin/notificacoes/historico/${notification.type}/${notification._id}`}
                  key={`${notification.type}-${notification._id}`}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={`mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl ${
                        notification.dismissedAt
                          ? "bg-muted text-muted-foreground"
                          : notification.readAt
                            ? "bg-primary/10 text-primary"
                            : "bg-app-warning/10 text-app-warning-ink"
                      }`}
                    >
                      {notification.readAt || notification.dismissedAt ? (
                        <Check className="size-4" />
                      ) : (
                        <Bell className="size-4" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">
                        {notification.guestName} · {notification.event.eventName}
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {notification.type === "request"
                          ? `Pedido ${notification.status === "pending" ? "pendente" : notification.status === "approved" ? "aprovado" : "recusado"}`
                          : `${notification.changes.length} alteração(ões) na resposta`}
                        {" · "}
                        {formatEventDate(notification.event.dateOfEvent)}
                      </span>
                    </span>
                  </div>
                  <span className="flex shrink-0 items-center justify-between gap-2 text-xs text-muted-foreground sm:justify-end">
                    <span className="inline-flex items-center gap-1">
                      <Clock3 className="size-3.5" />
                      {new Date(notification.createdAt).toLocaleString("pt-BR")}
                    </span>
                    {notification.dismissedAt && (
                      <span className="rounded-full bg-muted px-2.5 py-1">
                        Limpa do sino
                      </span>
                    )}
                    <ArrowRight className="hidden size-4 sm:block" />
                  </span>
                </Link>
              ))}
            </div>
          )}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border/70 p-4">
              <Button
                disabled={page <= 1 || loading}
                onClick={() => setPage((value) => value - 1)}
                size="sm"
                variant="outline"
              >
                Anterior
              </Button>
              <span className="text-xs text-muted-foreground">
                Página {page} de {totalPages}
              </span>
              <Button
                disabled={page >= totalPages || loading}
                onClick={() => setPage((value) => value + 1)}
                size="sm"
                variant="outline"
              >
                Próxima
              </Button>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

export function AdminNotificationDetailClient({
  type,
  notificationId,
}: {
  type: string;
  notificationId: string;
}) {
  const router = useRouter();
  const [notification, setNotification] = useState<HistoryNotification | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    fetch(
      `/api/dashboard/notifications/history/${type}/${notificationId}`,
      { cache: "no-store", signal: controller.signal },
    )
      .then(async (response) => {
        const data = (await response.json()) as
          | { notification: HistoryNotification }
          | { message?: string };
        if (response.status === 401) {
          router.replace("/admin/entrar");
          return null;
        }
        if (!response.ok || !("notification" in data)) {
          throw new Error(
            !("notification" in data) && data.message
              ? data.message
              : "Não foi possível carregar esta notificação.",
          );
        }
        const notification = data.notification;
        // Reading a detail is side-effect free. Mark it read through the existing
        // same-origin mutation endpoint after the detail has loaded successfully.
        if (!notification.readAt && !controller.signal.aborted) {
          const marked = await fetch("/api/dashboard/notifications", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(type === "request" ? { requestIds: [notificationId] } : { changeIds: [notificationId] }),
            signal: controller.signal,
          });
          if (marked.ok) notification.readAt = new Date().toISOString();
        }
        return notification;
      })
      .then((data) => {
        if (!controller.signal.aborted && data) setNotification(data);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        toast.error("Não foi possível abrir a notificação", {
          description: error instanceof Error ? error.message : "Tente novamente.",
        });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [notificationId, router, type]);

  return (
    <main className="min-h-[calc(100vh-72px)] bg-app-canvas">
      <div className="mx-auto w-full max-w-3xl px-4 pt-8 pb-14 sm:px-6 sm:pt-10">
        <Link
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"
          href="/admin/notificacoes"
        >
          <ArrowLeft className="size-4" />
          Histórico de notificações
        </Link>
        {loading ? (
          <div className="rounded-3xl border border-border/70 bg-card"><PageSpinner mode="section" label="Carregando notificação" /></div>
        ) : !notification ? (
          <p className="rounded-3xl border border-border/70 bg-card p-12 text-center text-sm text-muted-foreground">
            Notificação indisponível.
          </p>
        ) : (
          <article className="rounded-3xl border border-border/70 bg-card p-5 shadow-sm sm:p-8">
            <p className="text-xs font-semibold tracking-[0.18em] text-primary uppercase">
              {notification.type === "request"
                ? "Pedido de participação"
                : "Alteração de resposta"}
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold">
              {notification.guestName}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {notification.phone}
            </p>
            <div className="mt-6 grid gap-3 rounded-2xl bg-muted/40 p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">Evento</p>
                <p className="mt-1 font-semibold">{notification.event.eventName}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Data do evento</p>
                <p className="mt-1 font-semibold">
                  {formatEventDate(notification.event.dateOfEvent)}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Recebida em</p>
                <p className="mt-1 font-semibold">
                  {new Date(notification.createdAt).toLocaleString("pt-BR")}
                </p>
              </div>
              {notification.status && (
                <div>
                  <p className="text-xs text-muted-foreground">Status do pedido</p>
                  <p className="mt-1 font-semibold">
                    {notification.status === "pending"
                      ? "Pendente"
                      : notification.status === "approved"
                        ? "Aprovado"
                        : "Recusado"}
                  </p>
                </div>
              )}
            </div>
            {notification.changes.length > 0 && (
              <section className="mt-6">
                <h2 className="font-heading text-lg font-semibold">Alterações</h2>
                <ul className="mt-3 divide-y divide-border/70 rounded-2xl border border-border/70 px-4">
                  {notification.changes.map((change) => (
                    <li className="flex justify-between gap-4 py-3 text-sm" key={change.field}>
                      <span className="font-semibold">{fieldLabels[change.field]}</span>
                      <span className="text-right text-muted-foreground">
                        {formatChangeValue(change.field, change.from)} →{" "}
                        {formatChangeValue(change.field, change.to)}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </article>
        )}
      </div>
    </main>
  );
}
