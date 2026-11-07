"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { AddGuestDialog } from "@/components/dashboard/add-guest-dialog";
import { EventFormDialog } from "@/components/dashboard/event-form-dialog";
import { EventSettingsDialog } from "@/components/dashboard/event-settings-dialog";
import { GuestList } from "@/components/dashboard/guest-list";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { EventDetails } from "@/lib/event-management-types";
import { formatDateTime, formatEventDate } from "@/lib/date-format";

type Props = { eventId: string };

export function EventDetailClient({ eventId }: Props) {
  const router = useRouter();
  const [details, setDetails] = useState<EventDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [guestListKey, setGuestListKey] = useState(0);
  const detailsRequestId = useRef(0);

  const loadDetails = useCallback(async () => {
    const requestId = ++detailsRequestId.current;
    const response = await fetch(`/api/dashboard/events/${eventId}`, {
      cache: "no-store",
    });
    if (response.status === 401) {
      router.replace("/login");
      return;
    }
    const data = (await response.json()) as
      | EventDetails
      | { message?: string };
    if (!response.ok || !("event" in data)) {
      throw new Error(
        !("event" in data) && data.message
          ? data.message
          : "Não foi possível carregar o evento.",
      );
    }
    if (requestId === detailsRequestId.current) setDetails(data);
  }, [eventId, router]);

  function refreshDetails(settings?: {
    allowRsvpChanges: boolean;
    allowOpenList: boolean;
  }) {
    if (settings) {
      setDetails((current) =>
        current
          ? {
              ...current,
              event: { ...current.event, ...settings },
            }
          : current,
      );
    }
    void loadDetails().catch((error: unknown) => {
      toast.error("Não foi possível atualizar o evento", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    });
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadDetails()
        .catch((error: unknown) => {
          toast.error("Não foi possível abrir o evento", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetails]);

  const statCards = useMemo(() => {
    if (!details) return [];
    return [
      {
        label: "Pessoas confirmadas",
        value: details.stats.confirmedPeople,
        detail: `${details.stats.confirmed} confirmações`,
        color: "text-emerald-700",
      },
      {
        label: "Pendentes",
        value: details.stats.pending,
        detail: "Aguardando resposta",
        color: "text-amber-700",
      },
      {
        label: "Talvez",
        value: details.stats.maybe,
        detail: "Ainda decidindo",
        color: "text-violet-700",
      },
      {
        label: "Não vão",
        value: details.stats.declined,
        detail: "Respostas recebidas",
        color: "text-muted-foreground",
      },
    ];
  }, [details]);

  async function shareInvitation() {
    try {
      const response = await fetch(`/api/dashboard/events/${eventId}/invite`, {
        cache: "no-store",
      });
      const data = (await response.json()) as {
        token?: string;
        message?: string;
      };
      if (!response.ok || !data.token) {
        throw new Error(data.message ?? "Não foi possível gerar o link.");
      }
      const url = `${window.location.origin}/convite/${eventId}?token=${encodeURIComponent(data.token)}`;
      await navigator.clipboard.writeText(url);
      toast.success("Link do convite copiado", {
        description: "Agora é só enviar para seus convidados.",
      });
    } catch (error) {
      toast.error("Não foi possível copiar o link", {
        description:
          error instanceof Error
            ? error.message
            : "Confira as permissões da área de transferência do navegador.",
      });
    }
  }

  async function deleteEvent() {
    setDeleting(true);
    try {
      const response = await fetch(`/api/event/${eventId}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível excluir o evento.");
      }
      toast.success("Evento excluído");
      router.replace("/dashboard");
    } catch (error) {
      toast.error("Erro ao excluir evento", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <p className="text-sm text-muted-foreground" role="status">
          Carregando evento...
        </p>
      </main>
    );
  }

  if (!details) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <section className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-2xl font-semibold">Evento indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Não foi possível encontrar este evento.
          </p>
          <Link className="mt-5 inline-flex text-sm font-semibold text-primary" href="/dashboard">
            Voltar ao dashboard
          </Link>
        </section>
      </main>
    );
  }

  const { event, guests, stats } = details;

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8 lg:px-8">
        <div className="mb-5">
          <Button onClick={() => router.push("/dashboard")} variant="outline">
            ← Todos os eventos
          </Button>
        </div>

        <section className="overflow-hidden rounded-3xl border border-border/70 bg-card shadow-sm">
          <div
            aria-label={event.eventName}
            className="relative min-h-64 bg-cover bg-center sm:min-h-80"
            role="img"
            style={{ backgroundImage: `url("${event.image}")` }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 flex flex-col gap-5 p-5 text-white sm:flex-row sm:items-end sm:justify-between sm:p-8">
              <div>
                <p className="text-xs font-semibold tracking-[0.18em] text-white/75 uppercase">
                  {formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}
                </p>
                <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
                  {event.eventName}
                </h1>
                <p className="mt-2 text-sm text-white/85">
                  {event.addressOfEvent} · {event.city}, {event.state}
                </p>
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <Button
                  className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                  onClick={shareInvitation}
                  variant="outline"
                >
                  Compartilhar
                </Button>
                <Button
                  className="border-white/30 bg-white/10 text-white hover:bg-white/20"
                  onClick={() =>
                    window.open(
                      `/dashboard/events/${eventId}/print`,
                      "_blank",
                      "noopener,noreferrer",
                    )
                  }
                  variant="outline"
                >
                  Imprimir lista
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 border-t border-border/70 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex flex-wrap gap-2">
              <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${event.allowOpenList ? "bg-emerald-500/10 text-emerald-800" : "bg-amber-500/10 text-amber-800"}`}>
                {event.allowOpenList ? "Lista aberta" : "Novas entradas bloqueadas"}
              </span>
              <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${event.allowRsvpChanges ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                {event.allowRsvpChanges ? "Alteração de resposta ativa" : "Alteração de resposta desativada"}
              </span>
              {event.rsvpDeadline && (
                <span className="rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  Prazo: {formatDateTime(event.rsvpDeadline)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setEditOpen(true)} variant="outline">
                Editar evento
              </Button>
              <Button onClick={() => setSettingsOpen(true)} variant="outline">
                Configurações
              </Button>
              <Button onClick={() => setGuestOpen(true)}>
                + Adicionar convidado
              </Button>
              <Button
                onClick={() => setDeleteOpen(true)}
                variant="destructive"
              >
                Excluir
              </Button>
            </div>
          </div>
        </section>

        <section aria-label="Estatísticas de convidados" className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {statCards.map((stat) => (
            <article
              className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm sm:p-5"
              key={stat.label}
            >
              <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
              <p className={`mt-2 font-heading text-3xl font-semibold ${stat.color}`}>
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>
            </article>
          ))}
        </section>

        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border/70 bg-card px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">Pessoas na lista</p>
            <p className="mt-1 font-heading text-xl font-semibold">{stats.total}</p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-card px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">Respostas recebidas</p>
            <p className="mt-1 font-heading text-xl font-semibold">
              {stats.total - stats.pending}
            </p>
          </div>
          <div className="rounded-2xl border border-border/70 bg-card px-5 py-4">
            <p className="text-xs font-medium text-muted-foreground">Acompanhantes confirmados</p>
            <p className="mt-1 font-heading text-xl font-semibold">
              {stats.confirmedCompanions ?? 0}
            </p>
          </div>
        </div>

        <div className="mt-6">
          <GuestList
            allowCompanions={event.allowCompanions}
            maxCompanionsPerGuest={event.maxCompanionsPerGuest}
            eventId={eventId}
            guests={guests}
            key={guestListKey}
            onUpdated={refreshDetails}
          />
        </div>
      </div>

      {editOpen && (
        <EventFormDialog
          event={event}
          onOpenChange={setEditOpen}
          onSaved={refreshDetails}
          open={editOpen}
        />
      )}
      {settingsOpen && (
        <EventSettingsDialog
          event={event}
          key={`${event._id}-${event.allowRsvpChanges}-${event.allowOpenList}`}
          onOpenChange={setSettingsOpen}
          onSaved={refreshDetails}
          open={settingsOpen}
        />
      )}
      {guestOpen && (
        <AddGuestDialog
          eventId={eventId}
          onAdded={() => {
            setGuestListKey((key) => key + 1);
            refreshDetails();
          }}
          onOpenChange={setGuestOpen}
          open={guestOpen}
        />
      )}
      <AlertDialog onOpenChange={setDeleteOpen} open={deleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este evento?</AlertDialogTitle>
            <AlertDialogDescription>
              O evento e todos os convidados cadastrados serão removidos. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-white hover:bg-destructive/90"
              disabled={deleting}
              onClick={(clickEvent) => {
                clickEvent.preventDefault();
                void deleteEvent();
              }}
            >
              {deleting ? "Excluindo..." : "Excluir evento"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
