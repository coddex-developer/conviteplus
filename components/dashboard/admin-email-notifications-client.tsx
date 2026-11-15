"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { formatEventDate } from "@/lib/date-format";

type EmailNotificationItem = {
  _id: string;
  guestName: string;
  guestPhone: string;
  email: string;
  type: string;
  status: "pending" | "sent" | "failed" | "skipped";
  error: string;
  accepted: boolean;
  attemptCount: number;
  attemptedAt: string | null;
  createdAt: string;
  event: { _id: string; eventName: string; dateOfEvent: string } | null;
};

const typeLabels: Record<string, string> = {
  confirmed_reminder: "Lembrete de evento próximo",
  maybe_reminder: "Lembrete de confirmação",
  maybe_final_reminder: "Lembrete final de confirmação",
  declined_followup: "Convite ainda disponível",
  email_verification: "Verificação de e-mail",
  test: "E-mail de teste",
};

const statusLabels: Record<EmailNotificationItem["status"], string> = {
  pending: "Pendente",
  sent: "Enviado",
  failed: "Falhou",
  skipped: "Ignorado",
};

function statusClass(status: EmailNotificationItem["status"]) {
  if (status === "sent") return "bg-emerald-500/10 text-emerald-800";
  if (status === "failed") return "bg-destructive/10 text-destructive";
  if (status === "skipped") return "bg-amber-500/10 text-amber-800";
  return "bg-muted text-muted-foreground";
}

export function AdminEmailNotificationsClient() {
  const router = useRouter();
  const [items, setItems] = useState<EmailNotificationItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const response = await fetch(
      `/api/dashboard/email-notifications?page=${page}`,
      { cache: "no-store" },
    );
    const data = (await response.json()) as
      | {
          notifications: EmailNotificationItem[];
          pagination: { totalPages: number };
        }
      | { message?: string };
    if (response.status === 401) {
      router.replace("/login");
      return;
    }
    if (!response.ok || !("notifications" in data)) {
      throw new Error(
        !("notifications" in data) && data.message
          ? data.message
          : "Não foi possível carregar o histórico.",
      );
    }
    setItems(data.notifications);
    setTotalPages(data.pagination.totalPages);
  }, [page, router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load()
        .catch((error: unknown) => {
          toast.error("Não foi possível carregar o histórico de e-mails", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  return (
    <main className="min-h-[calc(100vh-72px)] bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-5xl px-4 pb-14 pt-8 sm:px-6 sm:pt-12">
        <Link
          className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground transition hover:text-primary"
          href="/dashboard/notifications"
        >
          <ArrowLeft className="size-4" />
          Notificações internas
        </Link>

        <div className="max-w-2xl">
          <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
            Painel administrativo
          </p>
          <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            E-mails enviados
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            Acompanhe as tentativas de envio automático. “Enviado” indica que o
            servidor SMTP aceitou a mensagem, não que ela foi aberta.
          </p>
        </div>

        {loading ? (
          <p
            className="mt-8 rounded-3xl border border-border/70 bg-card p-12 text-center text-sm text-muted-foreground"
            role="status"
          >
            Carregando histórico...
          </p>
        ) : items.length === 0 ? (
          <p className="mt-8 rounded-3xl border border-dashed border-border bg-card/70 p-12 text-center text-sm text-muted-foreground">
            Nenhum e-mail registrado até o momento.
          </p>
        ) : (
          <div className="mt-8 space-y-3">
            {items.map((item) => (
              <article
                className="rounded-2xl border border-border/70 bg-card p-4 sm:p-5"
                key={item._id}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{item.guestName || "—"}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(item.status)}`}
                      >
                        {statusLabels[item.status]}
                      </span>
                    </div>
                    <p className="mt-1 break-all text-sm text-muted-foreground">
                      <Mail className="mr-1 inline size-3.5" />
                      {item.email}
                    </p>
                    <p className="mt-1 text-sm">
                      {typeLabels[item.type] ?? item.type}
                    </p>
                    {item.event && (
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {item.event.eventName} ·{" "}
                        {formatEventDate(item.event.dateOfEvent)}
                      </p>
                    )}
                    {item.error && (
                      <p className="mt-2 rounded-lg bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                        {item.error}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {item.attemptedAt
                      ? new Date(item.attemptedAt).toLocaleString("pt-BR")
                      : new Date(item.createdAt).toLocaleString("pt-BR")}
                  </span>
                </div>
              </article>
            ))}

            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-4">
                <Button
                  disabled={page <= 1}
                  onClick={() => setPage((current) => current - 1)}
                  size="sm"
                  variant="outline"
                >
                  <ArrowLeft />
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
                  <ArrowRight />
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}

