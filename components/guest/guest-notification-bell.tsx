"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { formatEventDate } from "@/lib/date-format";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type GuestNotification = {
  _id: string;
  status: "pending" | "approved" | "rejected";
  updatedAt: string;
  event: {
    _id: string;
    eventName: string;
    dateOfEvent: string;
  };
};

type NotificationsResponse = {
  notifications: GuestNotification[];
};

const statusLabels: Record<GuestNotification["status"], string> = {
  pending: "Aguardando resposta",
  approved: "Pedido aprovado",
  rejected: "Pedido não aprovado",
};

export function GuestNotificationBell() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<GuestNotification[]>([]);
  const [open, setOpen] = useState(false);

  const loadNotifications = useCallback(async () => {
    const response = await fetch("/api/guest/notifications", {
      cache: "no-store",
    });
    const data = (await response.json()) as
      | NotificationsResponse
      | { message?: string };
    if (response.status === 401) {
      router.replace("/guest/login?next=%2Fguest%2Fdashboard");
      return;
    }
    if (!response.ok || !("notifications" in data)) {
      throw new Error(
        !("notifications" in data) && data.message
          ? data.message
          : "Não foi possível carregar suas notificações.",
      );
    }
    setNotifications(data.notifications);
  }, [router]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => {
      void loadNotifications().catch((error: unknown) => {
        toast.error("Não foi possível carregar suas notificações", {
          description:
            error instanceof Error ? error.message : "Tente novamente.",
        });
      });
    }, 0);
    const interval = window.setInterval(() => {
      void loadNotifications().catch((error: unknown) => {
        console.error("Falha ao atualizar notificações do convidado:", error);
      });
    }, 15_000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadNotifications]);

  const reviewedCount = notifications.filter(
    (notification) => notification.status !== "pending",
  ).length;

  return (
    <>
      <Button
        aria-label={`Notificações${reviewedCount ? `, ${reviewedCount} pedidos analisados` : ""}`}
        className="relative size-10"
        onClick={() => setOpen(true)}
        size="icon"
        variant="outline"
      >
        <Bell aria-hidden="true" className="size-5" />
        {reviewedCount > 0 && (
          <span className="absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] leading-5 font-bold text-primary-foreground">
            {reviewedCount > 99 ? "99+" : reviewedCount}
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
              Notificações dos seus pedidos
            </DialogTitle>
            <DialogDescription>
              Acompanhe a análise dos organizadores sobre seus pedidos de
              participação.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            {notifications.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Você ainda não solicitou participação em outros eventos.
              </p>
            ) : (
              notifications.map((notification) => (
                <article
                  className="rounded-xl border border-border/70 p-4"
                  key={notification._id}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{notification.event.eventName}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatEventDate(notification.event.dateOfEvent)}
                      </p>
                    </div>
                    <span
                      className={`w-fit shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${
                        notification.status === "pending"
                          ? "bg-amber-500/10 text-amber-800"
                          : notification.status === "approved"
                            ? "bg-emerald-500/10 text-emerald-800"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {statusLabels[notification.status]}
                    </span>
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">
                    Pedido atualizado em{" "}
                    {new Date(notification.updatedAt).toLocaleDateString(
                      "pt-BR",
                    )}
                  </p>
                </article>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
