"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock3,
  Copy,
  Mail,
  MapPin,
  Pencil,
  Printer,
  Settings2,
  Trash2,
  UserPlus,
  Users,
  UserRoundCheck,
  UserRoundX,
} from "lucide-react";
import { toast } from "sonner";
import { AddGuestDialog } from "@/components/dashboard/add-guest-dialog";
import { EventEmailNotificationsDialog } from "@/components/dashboard/event-email-notifications-dialog";
import { EventFormDialog } from "@/components/dashboard/event-form-dialog";
import { EventSettingsDialog } from "@/components/dashboard/event-settings-dialog";
import { GuestList } from "@/components/dashboard/guest-list";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EventDetails } from "@/lib/event-management-types";
import { formatDateTime } from "@/lib/date-format";
import { PageSpinner } from "@/components/ui/page-spinner";
import { PublishedEventOverview } from "@/components/organizer/published-event-overview";
import { PublicationToggle } from "@/components/organizer/publication-toggle";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";

type Props = { eventId: string; organizer?: boolean; publicationStatus?: EffectivePublicationStatus };

const statusBadges: Record<EffectivePublicationStatus, { label: string; tone: string; dot: string }> = {
  published: { label: "Publicado", tone: "bg-emerald-500/10 text-emerald-900", dot: "bg-emerald-600" },
  draft: { label: "Rascunho", tone: "bg-amber-500/10 text-amber-900", dot: "bg-amber-600" },
  paused: { label: "Despublicado", tone: "bg-amber-500/10 text-amber-900", dot: "bg-amber-600" },
  expired: { label: "Cobertura expirada", tone: "bg-red-500/10 text-red-900", dot: "bg-red-600" },
  archived: { label: "Arquivado", tone: "bg-muted text-muted-foreground", dot: "bg-muted-foreground" },
};

export function EventDetailClient({ eventId, organizer = false, publicationStatus }: Props) {
  // No admin o estado segue o campo `published`; no organizador vem calculado no servidor.
  const publicationActive = !organizer || publicationStatus === "published";
  const router = useRouter();
  const basePath = organizer ? `/organizador/eventos/${eventId}` : `/admin/eventos/${eventId}`;
  const [details, setDetails] = useState<EventDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [adjustmentsOpen, setAdjustmentsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [emailNotificationsOpen, setEmailNotificationsOpen] = useState(false);
  const [guestOpen, setGuestOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [guestListKey, setGuestListKey] = useState(0);
  const detailsRequestId = useRef(0);

  const loadDetails = useCallback(async () => {
    const requestId = ++detailsRequestId.current;
    const endpoint = organizer ? `/api/organizador/eventos/${eventId}` : `/api/dashboard/events/${eventId}`;
    const response = await fetch(endpoint, {
      cache: "no-store",
    });
    if (response.status === 401) {
      router.replace(organizer ? "/entrar" : "/admin/entrar");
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
  }, [eventId, organizer, router]);

  function refreshDetails(settings?: {
    allowRsvpChanges: boolean;
    allowOpenList: boolean;
    published: boolean;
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

  // Publicar pelo paywall só atualiza a página do servidor; recarrega os dados do cliente quando o estado muda.
  const lastStatus = useRef(publicationStatus);
  useEffect(() => {
    if (lastStatus.current === publicationStatus) return;
    lastStatus.current = publicationStatus;
    loadDetails().catch(() => undefined);
  }, [publicationStatus, loadDetails]);

  const statCards = useMemo(() => {
    if (!details) return [];
    return [
      {
        label: "Confirmados",
        value: details.stats.confirmedPeople,
        detail: `${details.stats.confirmed} confirmações`,
        icon: UserRoundCheck,
        color: "text-emerald-800",
        surface: "bg-emerald-500/10",
      },
      {
        label: "Pendentes",
        value: details.stats.pending,
        detail: "Aguardando resposta",
        icon: Clock3,
        color: "text-amber-800",
        surface: "bg-amber-500/10",
      },
      {
        label: "Talvez",
        value: details.stats.maybe,
        detail: "Ainda decidindo",
        icon: CalendarDays,
        color: "text-violet-800",
        surface: "bg-violet-500/10",
      },
      {
        label: "Não vão",
        value: details.stats.declined,
        detail: "Respostas recebidas",
        icon: UserRoundX,
        color: "text-muted-foreground",
        surface: "bg-muted",
      },
    ];
  }, [details]);

  async function shareInvitation() {
    try {
      const response = await fetch(organizer
        ? `/api/organizador/eventos/${eventId}/convite`
        : `/api/dashboard/events/${eventId}/invite`, {
        cache: "no-store",
      });
      const data = (await response.json()) as {
        token?: string;
        path?: string;
        message?: string;
      };
      if (!response.ok || (!data.token && !data.path)) {
        throw new Error(data.message ?? "Não foi possível gerar o link.");
      }
      const url = data.path
        ? new URL(data.path, window.location.origin).href
        : `${window.location.origin}/convite/${eventId}?token=${encodeURIComponent(data.token!)}`;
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
      router.replace("/admin");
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
    return <PageSpinner label="Carregando evento" />;
  }

  if (!details) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <section className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-2xl font-semibold">Evento indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Não foi possível encontrar este evento.
          </p>
          <Link className="mt-5 inline-flex text-sm font-semibold text-primary" href={organizer ? "/organizador/eventos" : "/admin"}>
            Voltar ao dashboard
          </Link>
        </section>
      </main>
    );
  }

  const { event, guests, stats } = details;
  const showPublishedOverview = organizer && publicationStatus === "published" && event.published !== false;

  return (
    <main className="min-h-screen bg-app-canvas">
      <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-24 sm:px-6 sm:pt-7 sm:pb-14 lg:px-8">
        <nav
          aria-label="Navegação do evento"
          className="mb-4 flex items-center justify-between gap-3"
        >
          <Link
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold text-muted-foreground transition hover:bg-card hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            href={organizer ? "/organizador/eventos" : "/admin"}
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Todos os eventos</span>
          </Link>
        </nav>

        {showPublishedOverview ? (
          <PublishedEventOverview
            details={details}
            basePath={basePath}
            onCopy={shareInvitation}
            onCommunication={() => setEmailNotificationsOpen(true)}
            onSettings={() => setAdjustmentsOpen(true)}
            publicationControl={<PublicationToggle eventId={eventId} status={publicationStatus} onChanged={refreshDetails} />}
          />
        ) : <>
        <section
          aria-labelledby="event-title"
          className="overflow-hidden rounded-app-2xl border border-app-line bg-app-surface shadow-app-sm"
        >
          <div
            aria-hidden="true"
            className="relative h-52 bg-cover bg-center sm:h-72 lg:h-80"
            style={{ backgroundImage: `url("${event.image}")` }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-8">
              <h1
                className="mt-2 max-w-3xl font-heading text-3xl font-semibold tracking-tight sm:text-4xl"
                id="event-title"
              >
                {event.eventName}
              </h1>
              <p className="mt-2 flex items-start gap-2 text-sm text-white/90 sm:text-base">
                <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <span>
                  {event.locationUrl ? (
                    <a
                      className="underline decoration-white/50 underline-offset-4 hover:text-white"
                      href={event.locationUrl}
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      {event.addressOfEvent} · {event.city}, {event.state}
                    </a>
                  ) : (
                    `${event.addressOfEvent} · ${event.city}, ${event.state}`
                  )}
                </span>
              </p>
            </div>
          </div>

          <div className="space-y-4 p-4 sm:p-6">
            <div className="flex flex-wrap gap-2" aria-label="Status do evento">
              {(() => {
                const badge = organizer && publicationStatus
                  ? statusBadges[publicationStatus]
                  : event.published !== false ? statusBadges.published : statusBadges.draft;
                return (
                  <span className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${badge.tone}`}>
                    <span aria-hidden="true" className={`size-1.5 rounded-full ${badge.dot}`} />
                    {badge.label}
                  </span>
                );
              })()}
              
              <span className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${event.allowRsvpChanges ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                <Check aria-hidden="true" className="size-3.5" />
                {event.allowRsvpChanges ? "Alteração de resposta ativa" : "Alteração de resposta desativada"}
              </span>
              {event.rsvpDeadline && (
                <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  <Clock3 aria-hidden="true" className="size-3.5" />
                  Prazo: {formatDateTime(event.rsvpDeadline)}
                </span>
              )}
              {event.allowCompanions && (
                <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                  <Users aria-hidden="true" className="size-3.5" />
                  {event.maxCompanionsPerGuest == null
                    ? "Acompanhantes permitidos"
                    : `Até ${event.maxCompanionsPerGuest} acompanhante(s)`}
                </span>
              )}
            </div>
          </div>
        </section>

        <section aria-label="Ações do evento" className="mt-4">
          <div className={`grid gap-2 ${organizer ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
            <Button
              aria-haspopup="dialog"
              className="min-h-12 gap-2 rounded-xl bg-card px-3 text-foreground hover:bg-muted"
              onClick={() => setAdjustmentsOpen(true)}
              variant="outline"
            >
              <Settings2 aria-hidden="true" className="size-4 text-primary" />
              <span>Ajustes</span>
            </Button>
            {organizer && publicationStatus && (
              <PublicationToggle eventId={eventId} status={publicationStatus} onChanged={refreshDetails} />
            )}
            {publicationActive && event.published !== false && <Button
              aria-label="Imprimir lista de convidados"
              className="min-h-12 gap-2 rounded-xl bg-card px-3 text-foreground hover:bg-muted"
              onClick={() =>
                window.open(
                  `${basePath}/imprimir`,
                  "_blank",
                  "noopener,noreferrer",
                )
              }
              variant="outline"
            >
              <Printer aria-hidden="true" className="size-4 text-primary" />
              <span>Imprimir</span>
            </Button>}
            {publicationActive && <Button
              aria-label="Copiar URL do convite"
              className="min-h-12 gap-2 rounded-xl bg-card px-3 text-foreground hover:bg-muted"
              onClick={shareInvitation}
              variant="outline"
            >
              <Copy aria-hidden="true" className="size-4 text-primary" />
              <span>Compartilhar</span>
            </Button>}
          </div>
        </section>

        <section aria-labelledby="attendance-heading" className="mt-8">
          <div className="mb-3 flex items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-[0.14em] text-primary uppercase">
                Acompanhamento
              </p>
              <h2
                className="mt-1 font-heading text-xl font-semibold sm:text-2xl"
                id="attendance-heading"
              >
                Presenças
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statCards.map((stat) => {
              const Icon = stat.icon;
              return (
                <article
                  aria-label={`${stat.label}: ${stat.value}. ${stat.detail}`}
                  className="rounded-2xl border border-border/70 bg-card p-4 shadow-sm shadow-primary/[0.03] sm:p-5"
                  key={stat.label}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
                      {stat.label}
                    </p>
                    <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${stat.surface} ${stat.color}`}>
                      <Icon aria-hidden="true" className="size-[18px]" />
                    </span>
                  </div>
                  <p className={`mt-3 font-heading text-3xl font-semibold tracking-tight ${stat.color}`}>
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {stat.detail}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <section
          aria-label="Resumo da lista de convidados"
          className="mt-3 grid grid-cols-1 divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0"
        >
          <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Users aria-hidden="true" className="size-[18px]" />
            </span>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{stats.total}</span>
              {" "}na lista
            </p>
          </div>
          <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-800">
              <Check aria-hidden="true" className="size-[18px]" />
            </span>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">
                {stats.total - stats.pending}
              </span>
              {" "}respostas recebidas
            </p>
          </div>
          <div className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-500/10 text-violet-800">
              <UserPlus aria-hidden="true" className="size-[18px]" />
            </span>
            <p className="text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">
                {stats.confirmedCompanions ?? 0}
              </span>
              {" "}acompanhantes confirmados
            </p>
          </div>
        </section>

        </>}

        <section id="lista-convidados" aria-label="Gerenciamento dos convidados" className="mt-8 scroll-mt-20">
          {showPublishedOverview && <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <Link href={`${basePath}/imprimir`} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-app-brand-ink">
              <Printer aria-hidden="true" className="size-4" /> Imprimir lista
            </Link>
            <Button onClick={() => setGuestOpen(true)} className="min-h-11"><UserPlus aria-hidden="true" />Adicionar convidado</Button>
          </div>}
          <GuestList
            allowCompanions={event.allowCompanions}
            maxCompanionsPerGuest={event.maxCompanionsPerGuest}
            eventId={eventId}
            guests={guests}
            key={guestListKey}
            onUpdated={refreshDetails}
            organizer={organizer}
          />
        </section>
      </div>

      {!showPublishedOverview && <Button
        className="fixed right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 h-14 gap-2 rounded-full px-5 shadow-xl shadow-primary/25 sm:right-8 lg:bottom-8"
        onClick={() => setGuestOpen(true)}
      >
        <UserPlus aria-hidden="true" className="size-5" />
        <span>Adicionar convidado</span>
      </Button>}

      <Dialog onOpenChange={setAdjustmentsOpen} open={adjustmentsOpen}>
        <DialogContent className="max-h-[min(90dvh,36rem)] w-[calc(100%-1.5rem)] max-w-md rounded-2xl p-5 sm:p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Gerenciar evento
            </p>
            <DialogTitle className="font-heading text-2xl font-semibold">
              Ajustes
            </DialogTitle>
            <DialogDescription>
              {organizer && !publicationActive
                ? "Edite as informações a qualquer momento. Publique o convite para liberar impressão e compartilhamento."
                : "Edite os dados e controle as opções deste evento."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <button
              className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => {
                setAdjustmentsOpen(false);
                if (organizer) router.push(`${basePath}/editar`);
                else setEditOpen(true);
              }}
              type="button"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Pencil aria-hidden="true" className="size-[18px]" />
              </span>
              <span>
                <span className="block text-sm font-semibold">Editar evento</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Atualizar nome, data, local ou imagem
                </span>
              </span>
            </button>
            {!organizer && <button
              className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => {
                setAdjustmentsOpen(false);
                setSettingsOpen(true);
              }}
              type="button"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Settings2 aria-hidden="true" className="size-[18px]" />
              </span>
              <span>
                <span className="block text-sm font-semibold">Configurações</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  Controlar confirmações e lista aberta
                </span>
              </span>
            </button>}
            {organizer && <button
              className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60"
              onClick={() => router.push(`${basePath}/confirmacoes`)}
              type="button"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary"><UserRoundCheck className="size-[18px]" /></span>
              <span><span className="block text-sm font-semibold">Confirmações</span><span className="mt-0.5 block text-xs text-muted-foreground">Analisar pedidos de participação</span></span>
            </button>}
            <button
              className="flex min-h-14 items-center gap-3 rounded-xl border border-border/70 px-4 text-left transition hover:border-primary/30 hover:bg-muted/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              onClick={() => {
                setAdjustmentsOpen(false);
                setEmailNotificationsOpen(true);
              }}
              type="button"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Mail aria-hidden="true" className="size-[18px]" />
              </span>
              <span>
                <span className="block text-sm font-semibold">
                  Notificações por e-mail
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {organizer ? "Ativar envios, mensagens, avisos e histórico" : "Ativar envios e personalizar mensagens"}
                </span>
              </span>
            </button>
            {!organizer && <button
              className="flex min-h-14 items-center gap-3 rounded-xl border border-destructive/20 px-4 text-left text-destructive transition hover:bg-destructive/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-destructive"
              onClick={() => {
                setAdjustmentsOpen(false);
                setDeleteOpen(true);
              }}
              type="button"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-destructive/10">
                <Trash2 aria-hidden="true" className="size-[18px]" />
              </span>
              <span>
                <span className="block text-sm font-semibold">Excluir evento</span>
                <span className="mt-0.5 block text-xs text-destructive/80">
                  Remover evento e os dados associados
                </span>
              </span>
            </button>}
          </div>
        </DialogContent>
      </Dialog>

      {!organizer && editOpen && (
        <EventFormDialog
          key={`${event._id}:${event.locationUrl ?? ""}:${event.companionPolicy ?? "anyone"}:${event.companionNotice ?? ""}`}
          event={event}
          onOpenChange={setEditOpen}
          onSaved={refreshDetails}
          open={editOpen}
        />
      )}
      {!organizer && settingsOpen && (
        <EventSettingsDialog
          event={event}
          key={`${event._id}-${event.allowRsvpChanges}-${event.allowOpenList}-${event.published !== false}`}
          onOpenChange={setSettingsOpen}
          onSaved={refreshDetails}
          open={settingsOpen}
        />
      )}
      {emailNotificationsOpen && (
        <EventEmailNotificationsDialog
          eventId={eventId}
          organizer={organizer}
          onOpenChange={setEmailNotificationsOpen}
          onSaved={refreshDetails}
          open={emailNotificationsOpen}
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
          organizer={organizer}
        />
      )}
      {!organizer && <AlertDialog onOpenChange={setDeleteOpen} open={deleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir este evento?</AlertDialogTitle>
            <AlertDialogDescription>
              O evento, os convidados, os pedidos de participação e as notificações
              relacionados serão removidos. Essa ação não pode ser desfeita.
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
      </AlertDialog>}
    </main>
  );
}
