"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { Button } from "@/components/ui/button";
import { EventCore, GuestStatus } from "@/lib/event-management-types";

type Account = {
  name: string;
  phone: string;
  email: string | null;
  googleLinked: boolean;
};

type GuestResponse = {
  _id: string;
  eventId: string;
  name: string;
  status: GuestStatus;
  companionCount: number;
  event: EventCore & { image: string };
};

type ParticipationRequest = {
  _id: string;
  eventId: string;
  status: "pending" | "approved" | "rejected";
  updatedAt: string;
  event: EventCore & { image: string };
};

type GuestDashboardData = {
  account: Account;
  googleOAuthEnabled: boolean;
  responses: GuestResponse[];
  requests: ParticipationRequest[];
};

const responseLabels: Record<GuestStatus, string> = {
  pending: "Pendente — responda abaixo",
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
};

const requestLabels: Record<ParticipationRequest["status"], string> = {
  pending: "Aguardando aprovação do organizador",
  approved: "Pedido aprovado — evento na sua lista",
  rejected: "Pedido não aprovado",
};

function isClosed(event: EventCore) {
  return !!event.rsvpDeadline && new Date(event.rsvpDeadline).getTime() <= Date.now();
}

export function GuestDashboardClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<GuestDashboardData | null>(null);
  const [savingResponse, setSavingResponse] = useState("");
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    const response = await fetch("/api/guest/dashboard", { cache: "no-store" });
    const result = (await response.json()) as
      | GuestDashboardData
      | { message?: string };
    if (response.status === 401) {
      router.replace("/guest/login");
      return;
    }
    if (!response.ok || !("account" in result)) {
      throw new Error(
        !("account" in result) && result.message
          ? result.message
          : "Não foi possível carregar sua área.",
      );
    }
    setData(result);
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadDashboard()
        .catch((error: unknown) => {
          toast.error("Não foi possível carregar sua conta", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDashboard]);

  async function updateResponse(item: GuestResponse, status: Exclude<GuestStatus, "pending">) {
    setSavingResponse(item._id);
    try {
      const response = await fetch(`/api/rsvp/${item.eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          companionCount:
            status === "confirmed" && item.event.allowCompanions
              ? item.companionCount
              : 0,
        }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível atualizar a resposta.");
      }
      toast.success("Resposta atualizada");
      await loadDashboard();
    } catch (error) {
      toast.error("Não foi possível atualizar sua resposta", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setSavingResponse("");
    }
  }

  async function logout() {
    await fetch("/api/guest/auth/session", { method: "DELETE" });
    router.replace("/guest/login");
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <p className="text-sm text-muted-foreground" role="status">
          Carregando seu dashboard...
        </p>
      </main>
    );
  }

  if (!data) return null;

  const requestsByEvent = new Map(
    data.requests.map((request) => [request.eventId, request]),
  );
  const googleError = searchParams.get("googleError");
  const googleErrorMessage =
    googleError === "already_linked"
      ? "Esta conta Google já está vinculada a outra conta de convidado."
      : googleError === "email_in_use"
        ? "O e-mail Google já está associado a outra conta."
        : googleError === "session"
          ? "Sua sessão expirou. Abra novamente seu convite para vincular o Google."
          : googleError
            ? "Não foi possível vincular o Google. Tente novamente."
            : "";

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background">
      <div className="mx-auto w-full max-w-5xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 pb-5">
          <Link className="flex items-center gap-3" href="/">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground">
              C+
            </span>
            <span className="font-heading text-lg font-semibold">ConvitePlus</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              className="rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-card hover:text-foreground"
              href="/"
            >
              Ver eventos
            </Link>
            <Button onClick={logout} variant="outline">
              Sair
            </Button>
          </div>
        </header>

        <section className="pt-8">
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            Área do convidado
          </p>
          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
            Olá{data.account.name ? `, ${data.account.name}` : ""}!
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Gerencie suas presenças e pedidos de participação.
          </p>
        </section>

        {googleErrorMessage && (
          <p
            className="mt-5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm leading-5 text-amber-950"
            role="alert"
          >
            {googleErrorMessage}
          </p>
        )}

        {data.googleOAuthEnabled && !data.account.googleLinked && (
          <section
            aria-labelledby="google-link-heading"
            className="mt-6 flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div>
              <h2 className="font-heading text-lg font-semibold" id="google-link-heading">
                Vincule sua conta Google
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Conecte o Google para entrar novamente após sua sessão expirar.
                Seus eventos, respostas e pedidos serão preservados.
              </p>
            </div>
            <a
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              href="/api/guest/auth/google?mode=link"
            >
              Vincular Google
            </a>
          </section>
        )}

        {data.account.googleLinked && (
          <section className="mt-6 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <p className="text-sm font-medium">
              Conta Google vinculada{data.account.email ? `: ${data.account.email}` : ""}
            </p>
          </section>
        )}

        <section className="mt-9">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-heading text-2xl font-semibold">Meus eventos</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Respostas associadas ao telefone {data.account.phone}
              </p>
            </div>
          </div>
          {data.responses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-10 text-center">
              <p className="font-medium">Ainda não há respostas vinculadas</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Explore os eventos públicos e solicite participação.
              </p>
            </div>
          ) : (
            <div className="grid gap-4">
              {data.responses.map((item) => {
                const request = requestsByEvent.get(item.eventId);
                const closed = isClosed(item.event);
                const canChange =
                  !closed &&
                  item.event.allowRsvpChanges &&
                  item.status !== "pending";
                return (
                  <article
                    className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm"
                    key={item._id}
                  >
                    <Link
                      className="block p-5 transition hover:bg-muted/30 sm:p-6"
                      href={`/event/${item.eventId}`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="font-heading text-lg font-semibold">
                            {item.event.eventName}
                          </h3>
                          <p className="mt-1 text-sm text-muted-foreground">
                            {formatEventDate(item.event.dateOfEvent)} · {item.event.timeOfEvent}
                            {" · "}{item.event.city}, {item.event.state}
                          </p>
                          {item.event.rsvpDeadline && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Respostas até {formatDateTime(item.event.rsvpDeadline)}
                            </p>
                          )}
                        </div>
                        <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                          {request?.status === "pending"
                            ? requestLabels.pending
                            : responseLabels[item.status]}
                        </span>
                      </div>
                    </Link>
                    <div className="flex flex-col gap-3 border-t border-border/70 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div className="text-sm text-muted-foreground">
                        {item.status === "confirmed" && item.event.allowCompanions
                          ? `${item.companionCount + 1} pessoa(s) confirmada(s)`
                          : item.status === "pending"
                            ? request?.status === "approved"
                              ? "Aprovado pelo organizador. Escolha sua resposta."
                              : "Aguardando sua resposta"
                            : responseLabels[item.status]}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(["confirmed", "maybe", "declined"] as const).map((status) => (
                          <Button
                            disabled={
                              savingResponse === item._id ||
                              closed ||
                              (!canChange && item.status !== "pending")
                            }
                            key={status}
                            onClick={() => void updateResponse(item, status)}
                            size="sm"
                            variant={item.status === status ? "default" : "outline"}
                          >
                            {status === "confirmed"
                              ? "Vou"
                              : status === "maybe"
                                ? "Talvez"
                                : "Não vou"}
                          </Button>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-9">
          <h2 className="font-heading text-2xl font-semibold">Pedidos de participação</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Eventos do catálogo precisam de aprovação do organizador.
          </p>
          {data.requests.length === 0 ? (
            <p className="mt-4 rounded-2xl border border-dashed border-border bg-card/70 p-6 text-sm text-muted-foreground">
              Você ainda não solicitou participação em outros eventos.
            </p>
          ) : (
            <div className="mt-4 grid gap-3">
              {data.requests.map((request) => (
                <Link
                  className="flex flex-col gap-2 rounded-2xl border border-border/70 bg-card p-5 transition hover:border-primary/30 sm:flex-row sm:items-center sm:justify-between"
                  href={`/event/${request.eventId}`}
                  key={request._id}
                >
                  <span className="font-semibold">{request.event.eventName}</span>
                  <span className="text-sm text-muted-foreground">
                    {requestLabels[request.status]}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
