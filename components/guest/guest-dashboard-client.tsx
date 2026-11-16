"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  CalendarDays,
  ChevronRight,
  LogOut,
  MapPin,
  Menu,
  Search,
  Settings2,
  XCircle,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { formatEventDate } from "@/lib/date-format";
import { EventCore, GuestStatus } from "@/lib/event-management-types";
import {
  GuestAccount,
  GuestAccountSettingsDialog,
} from "@/components/guest/guest-account-settings-dialog";
import { GuestNotificationBell } from "@/components/guest/guest-notification-bell";
import { GuestDashboardFooter } from "@/components/guest/guest-dashboard-footer";
import { GuestDashboardNavigation } from "@/components/guest/guest-dashboard-navigation";
import { GuestMigrationModal } from "@/components/guest/guest-migration-modal";
import { GuestProfileModal } from "@/components/guest/guest-profile-modal";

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
  account: GuestAccount;
  googleOAuthEnabled: boolean;
  responses: GuestResponse[];
  requests: ParticipationRequest[];
};

const responseLabels: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
};

const requestLabels: Record<ParticipationRequest["status"], string> = {
  pending: "Aguardando aprovação do organizador",
  approved: "Pedido aprovado — evento na sua lista",
  rejected: "Pedido não aprovado",
};

export function GuestDashboardClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [data, setData] = useState<GuestDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [cancellingRequestId, setCancellingRequestId] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [profileOpen, setProfileOpen] = useState(false);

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
    if (data && !data.account.migrationRequired && !data.account.phone) {
      setProfileOpen(true);
    }
  }, [data]);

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

  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/guest/auth/session", {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Não foi possível encerrar a sessão.");
      router.replace("/guest/login");
    } catch (error) {
      toast.error("Não foi possível sair", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setLoggingOut(false);
    }

  }

  async function cancelParticipationRequest(request: ParticipationRequest) {
    setCancellingRequestId(request._id);
    try {
      const response = await fetch(
        `/api/guest/events/${request.eventId}/request`,
        { method: "DELETE" },
      );
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(result.message ?? "Não foi possível cancelar o pedido.");
      }
      toast.success("Pedido cancelado", { description: result.message });
      void loadDashboard().catch((error: unknown) => {
        toast.error("Pedido cancelado, mas o dashboard não foi atualizado", {
          description:
            error instanceof Error ? error.message : "Atualize a página.",
        });
      });
    } catch (error) {
      toast.error("Não foi possível cancelar o pedido", {
        description:
          error instanceof Error ? error.message : "Tente novamente.",
      });
    } finally {
      setCancellingRequestId("");
    }
  }

  const filteredResponses = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("pt-BR");
    if (!query || !data) return data?.responses ?? [];
    return data.responses.filter((item) =>
      [
        item.event.eventName,
        item.event.addressOfEvent,
        item.event.city,
        item.event.state,
        formatEventDate(item.event.dateOfEvent),
      ]
        .join(" ")
        .toLocaleLowerCase("pt-BR")
        .includes(query),
    );
  }, [data, searchQuery]);

  if (loading) {
    return (
      <main className="flex min-h-screen flex-col">
        <GuestDashboardNavigation />
        <div className="flex flex-1 items-center justify-center px-4">
          <p className="text-sm text-muted-foreground" role="status">
            Carregando seu dashboard...
          </p>
        </div>
        <GuestDashboardFooter />
      </main>
    );
  }

  if (!data) return null;

  const closeMenu = () => setMenuOpen(false);

  const googleError = searchParams.get("googleError");
  const googleErrorMessage =
    googleError === "already_linked"
      ? "Esta conta Google já está vinculada a outra conta de convidado."
      : googleError === "email_in_use"
        ? "O e-mail Google já está associado a outra conta."
        : googleError === "session"
          ? "Sua sessão expirou. Abra novamente seu convite para vincular o Google."
          : googleError === "exchange"
            ? "O Google recusou a autenticação. Confira o Client ID, o Client Secret, a PUBLIC_APP_URL e a URI de redirecionamento cadastrada no Google Cloud."
            : googleError === "configuration"
              ? "A configuração do Google está incompleta no servidor. Verifique a PUBLIC_APP_URL e as credenciais OAuth."
              : googleError === "identity"
                ? "O Google não confirmou sua identidade. Tente novamente ou confira a configuração do OAuth."
                : googleError === "cancelled"
                  ? "O vínculo com Google foi cancelado."
                  : googleError === "state"
                    ? "A tentativa expirou ou não é mais válida. Inicie o vínculo com Google novamente."
                    : googleError === "server"
                      ? "Ocorreu um erro ao vincular sua conta. Tente novamente em alguns instantes."
                      : googleError
                        ? "Não foi possível vincular o Google. Tente novamente."
                        : "";

  return (
    <main className="flex min-h-screen flex-col bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 shadow-sm shadow-primary/[0.03] backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            aria-label="ConvitePlus, área do convidado"
            className="flex min-w-0 items-center gap-3"
            href="/guest/dashboard"
            onClick={closeMenu}
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
              C+
            </span>
            <span className="truncate font-heading text-base font-semibold tracking-tight sm:text-lg">
              ConvitePlus
            </span>
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold tracking-wide text-primary sm:inline-flex">
              CONVIDADO
            </span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <GuestNotificationBell />
            <button
              aria-expanded={menuOpen}
              aria-label={menuOpen ? "Fechar menu" : "Abrir menu"}
              className="inline-flex size-10 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted hover:text-foreground"
              onClick={() => setMenuOpen((open) => !open)}
              type="button"
            >
              {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav
            aria-label="Menu do convidado"
            className="border-t border-border/70 bg-background px-4 py-3 shadow-lg shadow-primary/[0.03]"
          >
            <div className="mx-auto grid max-w-7xl gap-1 sm:grid-cols-2 lg:grid-cols-5">
              <button
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
                onClick={() => {
                  closeMenu();
                  document
                    .getElementById("my-events")
                    ?.scrollIntoView({ behavior: "smooth" });
                }}
                type="button"
              >
                <CalendarDays className="size-[18px]" />
                Meus eventos
              </button>
              <button
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold text-muted-foreground transition hover:bg-muted hover:text-foreground"
                onClick={() => {
                  closeMenu();
                  setSettingsOpen(true);
                }}
                type="button"
              >
                <Settings2 className="size-[18px]" />
                Configurações
              </button>
              <Link
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground"
                href="/"
                onClick={closeMenu}
              >
                <MapPin className="size-[18px]" />
                Ver eventos públicos
                <ChevronRight className="ml-auto size-4" />
              </Link>
              <button
                className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium text-muted-foreground transition hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                disabled={loggingOut}
                onClick={() => {
                  closeMenu();
                  void logout();
                }}
                type="button"
              >
                <LogOut className="size-[18px]" />
                {loggingOut ? "Saindo..." : "Sair"}
              </button>
            </div>
          </nav>
        )}
      </header>

      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-14 pt-7 sm:px-6 sm:pt-10">
        <section className="rounded-3xl border border-border/70 bg-card/80 p-5 shadow-sm shadow-primary/[0.03] sm:p-8">
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            Área do convidado
          </p>
          <div className="mt-2 flex items-center gap-4">
            {data.account.googlePicture ? (
              <span
                aria-label={`Foto do perfil de ${data.account.name || "convidado"}`}
                className="size-14 shrink-0 rounded-full border-2 border-background bg-cover bg-center shadow-md"
                role="img"
                style={{
                  backgroundImage: `url(${JSON.stringify(data.account.googlePicture)})`,
                }}
              />
            ) : null}
            <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Olá{data.account.name ? `, ${data.account.name}` : ""}!
            </h1>
          </div>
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

        {!data.account.phone && (
          <section
            aria-labelledby="contact-phone-heading"
            className="mt-6 flex flex-col gap-4 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
          >
            <div>
              <h2
                className="font-heading text-lg font-semibold"
                id="contact-phone-heading"
              >
                Adicione um telefone para contato
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Sua conta Google já está pronta. O telefone é opcional e pode
                ser adicionado agora ou depois nas configurações da conta.
              </p>
            </div>
            <button
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
              onClick={() => setSettingsOpen(true)}
              type="button"
            >
              Adicionar telefone
            </button>
          </section>
        )}

        {data.googleOAuthEnabled &&
          !data.account.googleLinked &&
          data.account.migrationRequired && (
            <section
              aria-labelledby="google-link-heading"
              className="mt-6 flex flex-col gap-4 rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
            >
              <div>
                <h2
                  className="font-heading text-lg font-semibold"
                  id="google-link-heading"
                >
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

        <section className="mt-9 scroll-mt-24" id="my-events">
          <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 className="font-heading text-2xl font-semibold">Meus eventos</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                {data.account.phone
                  ? `Respostas associadas ao telefone ${data.account.phone}`
                  : "Respostas associadas à sua conta"}
              </p>
            </div>
            {data.responses.length > 0 && (
              <label className="relative block w-full sm:max-w-sm">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  aria-label="Buscar nos meus eventos"
                  className="h-11 w-full rounded-xl border border-border bg-card pl-10 pr-4 text-sm outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/10"
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Buscar evento, local ou cidade..."
                  type="search"
                  value={searchQuery}
                />
              </label>
            )}
          </div>
          {data.responses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-10 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <CalendarDays className="size-5" />
              </span>
              <p className="mt-4 font-medium">Ainda não há eventos na sua lista</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Explore os eventos públicos e solicite participação.
              </p>
              <Link
                className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                href="/"
              >
                Ver eventos
              </Link>
            </div>
          ) : filteredResponses.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-10 text-center">
              <p className="font-medium">Nenhum evento encontrado</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Tente buscar por outro nome, data ou local.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filteredResponses.map((item) => (
                  <Link
                    aria-label={`Ver detalhes do evento ${item.event.eventName}`}
                    className="group w-full overflow-hidden rounded-2xl border border-border/70 bg-card text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    href={`/guest/events/${item.eventId}`}
                    key={item._id}
                  >
                    <div
                      aria-hidden="true"
                      className="relative h-36 bg-muted bg-cover bg-center transition duration-500 group-hover:scale-[1.02]"
                      style={{
                        backgroundImage: `linear-gradient(0deg, rgb(15 23 42 / 70%), rgb(15 23 42 / 0%)), url("${item.event.image}")`,
                      }}
                    >
                      <span className="absolute right-3 bottom-3 left-3 line-clamp-1 font-heading text-lg font-semibold text-white">
                        {item.event.eventName}
                      </span>
                    </div>
                    <div className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                          <CalendarDays className="size-4 shrink-0 text-primary" />
                          <span className="truncate">
                            {formatEventDate(item.event.dateOfEvent)} ·{" "}
                            {item.event.timeOfEvent}
                          </span>
                        </span>
                        <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
                          {responseLabels[item.status]}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                          <MapPin className="size-4 shrink-0 text-primary" />
                          <span className="truncate">
                            {item.event.city}, {item.event.state}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                          Detalhes
                          <ChevronRight className="size-4" />
                        </span>
                      </div>
                    </div>
                  </Link>
              ))}
            </div>
          )}
        </section>

        <section className="mt-9">
          <h2 className="font-heading text-2xl font-semibold">Histórico de pedidos de participação</h2>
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
                <article
                  className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-card p-5 sm:flex-row sm:items-center sm:justify-between"
                  key={request._id}
                >
                  <Link
                    className="flex min-w-0 flex-col gap-1 transition hover:text-primary"
                    href={`/evento/${request.eventId}`}
                  >
                    <span className="font-semibold">{request.event.eventName}</span>
                    <span className="text-sm text-muted-foreground">
                      {requestLabels[request.status]}
                    </span>
                  </Link>
                  {request.status === "pending" && (
                    <button
                      className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl border border-destructive/20 px-3 text-sm font-semibold text-destructive transition hover:bg-destructive/5 disabled:cursor-not-allowed disabled:opacity-60"
                      disabled={cancellingRequestId === request._id}
                      onClick={() => void cancelParticipationRequest(request)}
                      type="button"
                    >
                      <XCircle className="size-4" />
                      {cancellingRequestId === request._id
                        ? "Cancelando..."
                        : "Cancelar solicitação"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      <GuestMigrationModal
        open={data.account.migrationRequired === true}
        onDone={() => void loadDashboard()}
      />
      <GuestProfileModal
        account={data.account}
        onOpenChange={setProfileOpen}
        onSaved={(account) =>
          setData((current) =>
            current
              ? {
                  ...current,
                  account: {
                    ...current.account,
                    name: account.name,
                    phone: account.phone,
                  },
                }
              : current,
          )
        }
        open={profileOpen}
      />
      <GuestAccountSettingsDialog
        account={data.account}
        key={`${data.account.phone}:${data.account.name}`}
        onDeleted={() => {
          setData(null);
          router.replace("/guest/login");
        }}
        onOpenChange={setSettingsOpen}
        onSaved={(account) =>
          setData((current) => (current ? { ...current, account } : current))
        }
        open={settingsOpen}
      />
      <GuestDashboardFooter />
    </main>
  );
}
