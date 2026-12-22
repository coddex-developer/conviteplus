"use client";
import { invitationMessage } from "@/lib/invitation-share";
import { copyTextToClipboard } from "@/lib/clipboard";

import { BackLink } from "@/components/ui/back-link";
import { ControlButton } from "@/components/ui/controls";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Clock3,
  Copy,
  Mail,
  Megaphone,
  History,
  ChevronRight,
  MapPin,
  Pencil,
  Printer,
  Settings2,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AddGuestDialog } from "@/components/dashboard/add-guest-dialog";
import type { OrganizerGuestFormOptions } from "@/components/organizer/organizer-guests";
import { EventEmailNotificationsDialog } from "@/components/dashboard/event-email-notifications-dialog";
import { EventFormDialog } from "@/components/dashboard/event-form-dialog";
import { EventSettingsDialog } from "@/components/dashboard/event-settings-dialog";
import { EventAttendanceSummary } from "@/components/dashboard/event-attendance-summary";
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
import { EventOverviewSkeleton } from "@/components/organizer/event-overview-skeleton";
import { PublishedEventOverview } from "@/components/organizer/published-event-overview";
import { PublicationToggle } from "@/components/organizer/publication-toggle";
import type { EffectivePublicationStatus } from "@/lib/event-publication-status";

type Props = { eventId: string; organizer?: boolean; publicationStatus?: EffectivePublicationStatus; organizerIntro?: ReactNode; organizerActions?: ReactNode; publicInvitationHref?: string; organizerGuestOptions?: OrganizerGuestFormOptions };

const statusBadges: Record<EffectivePublicationStatus, { label: string; tone: string; dot: string }> = {
  published: { label: "Publicado", tone: "bg-app-success/10 text-app-success-ink", dot: "bg-app-success" },
  draft: { label: "Rascunho", tone: "bg-app-warning/10 text-app-warning-ink", dot: "bg-app-warning" },
  paused: { label: "Despublicado", tone: "bg-app-warning/10 text-app-warning-ink", dot: "bg-app-warning" },
  expired: { label: "Expirado", tone: "bg-app-danger/10 text-app-danger-ink", dot: "bg-app-danger" },
  archived: { label: "Arquivado", tone: "bg-muted text-muted-foreground", dot: "bg-muted-foreground" },
};

export function EventDetailClient({ eventId, organizer = false, publicationStatus, organizerIntro, organizerActions, publicInvitationHref, organizerGuestOptions }: Props) {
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
  useEffect(() => {
    if (!organizer) return;
    const openActions = () => { if (window.location.hash === "#event-overview-actions") setAdjustmentsOpen(true); };
    openActions();
    window.addEventListener("hashchange", openActions);
    return () => window.removeEventListener("hashchange", openActions);
  }, [organizer]);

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
      if (!await copyTextToClipboard(invitationMessage(url))) throw new Error("Confira as permissões da área de transferência do navegador.");
      toast.success("Mensagem e link copiados", {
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
    return organizer ? <EventOverviewSkeleton /> : <PageSpinner label="Carregando evento" />;
  }

  if (!details) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <section className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-2xl font-semibold">Evento indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Não foi possível encontrar este evento.
          </p>
          <BackLink className="mt-5" href={organizer ? "/organizador/eventos" : "/admin"}>Voltar ao dashboard</BackLink>
        </section>
      </main>
    );
  }

  const { event, guests, stats } = details;
  const showPublishedOverview = organizer;
  const guestSection = <section id="lista-convidados" aria-label="Gerenciamento dos convidados" className={`min-w-0 w-full max-w-full scroll-mt-32 ${organizer ? "" : "mt-8"}`}>
    <GuestList allowCompanions={event.allowCompanions} maxCompanionsPerGuest={event.maxCompanionsPerGuest} eventId={eventId} guests={guests} key={guestListKey} onUpdated={refreshDetails} organizer={organizer}
      headingActions={organizer && publicationStatus !== "archived" ? <><Link href={`${basePath}/convidados`} className="inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-app-brand-ink sm:text-sm"><span>Ver lista<span className="hidden sm:inline"> completa</span></span><span aria-hidden="true">→</span></Link><Button onClick={() => setGuestOpen(true)} className="hidden min-h-11 sm:inline-flex"><UserPlus aria-hidden="true" />Adicionar convidado</Button></> : undefined}/>
  </section>;

  return (
    <main className="min-h-screen min-w-0 w-full max-w-full bg-app-canvas">
      <div className="mx-auto w-full min-w-0 max-w-7xl pb-24 sm:pb-14">
        {!organizer && <nav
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
        </nav>}

        {showPublishedOverview ? (
          <PublishedEventOverview
            details={details}
            status={publicationStatus}
            nextSteps={organizerIntro}
            publicInvitationHref={publicInvitationHref}
            basePath={basePath}
            onSettings={() => setAdjustmentsOpen(true)}
          >{guestSection}</PublishedEventOverview>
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
              <PublicationToggle eventId={eventId} status={publicationStatus ?? "draft"} onChanged={refreshDetails} />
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

        <EventAttendanceSummary stats={stats} />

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
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-app-success/10 text-app-success-ink">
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
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-app-brand/10 text-app-brand-ink">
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

        {!organizer && guestSection}
      </div>

      {(!organizer || publicationStatus !== "archived") && <Button
        className={`fixed right-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-40 h-14 gap-2 rounded-full shadow-xl shadow-primary/25 sm:right-8 lg:bottom-8 ${showPublishedOverview ? "w-14 p-0 sm:hidden" : "px-5"}`} aria-label="Adicionar convidado"
        onClick={() => setGuestOpen(true)}
      >
        <UserPlus aria-hidden="true" className="size-5" />
        <span className={showPublishedOverview ? "sr-only" : ""}>Adicionar convidado</span>
      </Button>}

      <Dialog onOpenChange={setAdjustmentsOpen} open={adjustmentsOpen}>
        <DialogContent className="max-h-[min(90dvh,48rem)] w-[calc(100%-1.5rem)] max-w-lg rounded-2xl p-4 sm:p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
              Gerenciar evento
            </p>
            <DialogTitle className="font-heading text-2xl font-semibold">
              Ajustes
            </DialogTitle>
            <DialogDescription>
              {organizer ? "Gerencie a comunicação, os dados e as ações do evento." : "Edite os dados e controle as opções deste evento."}
            </DialogDescription>
          </DialogHeader>
          {organizer ? <div className="grid min-w-0 gap-4">
            <section className="space-y-2" aria-label="Comunicação">
              <h3 className="text-sm font-semibold">Comunicação</h3>
              {publicationStatus !== "archived" && <>
                <Link href={`${basePath}/aviso`} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={() => setAdjustmentsOpen(false)}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Megaphone aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Enviar aviso</span><span className="mt-0.5 block text-xs text-app-ink-muted">Envie mensagens aos convidados.</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></Link>
                <ControlButton type="button" className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={() => { setAdjustmentsOpen(false); setEmailNotificationsOpen(true); }}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><Mail aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Notificações por e-mail</span><span className="mt-0.5 block text-xs text-app-ink-muted">Configure envios e mensagens automáticas.</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></ControlButton>
              </>}
              <Link href={`${basePath}/emails`} className="flex min-h-14 w-full min-w-0 items-center gap-3 rounded-xl border border-app-line px-3 py-2 text-left transition hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60" onClick={() => setAdjustmentsOpen(false)}><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"><History aria-hidden="true" className="size-5"/></span><span className="min-w-0 flex-1"><span className="block text-sm font-semibold">Histórico de mensagens</span><span className="mt-0.5 block text-xs text-app-ink-muted">Acompanhe os e-mails enviados.</span></span><ChevronRight aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/></Link>
            </section>
            {organizerActions}
          </div> : <div className="grid gap-2">
            {!organizer && <ControlButton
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
            </ControlButton>}
            {!organizer && <ControlButton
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
            </ControlButton>}
            <ControlButton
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
            </ControlButton>
            {!organizer && <ControlButton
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
            </ControlButton>}
          </div>}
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
          organizerGuestOptions={organizerGuestOptions}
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
