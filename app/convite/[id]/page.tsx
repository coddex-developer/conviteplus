"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import {
  useParams,
  usePathname,
  useRouter,
  useSearchParams,
} from "next/navigation";
import { Suspense } from "react";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { toast } from "sonner";
import {
  CalendarDays,
  CircleCheck,
  CircleExclamationPoint,
  Clock3,
  ClockExclamationPoint,
  MapPin,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { BrazilianPhoneInput } from "@/components/ui/brazilian-phone-input";
import { MarkdownContent } from "@/components/ui/markdown-content";
import { PublicNavbar } from "@/components/public-navbar";
import { getCompanionNotice } from "@/lib/companion-policy";
import type { CompanionPolicy } from "@/lib/event-management-types";
import { isResponseClosed } from "@/components/guest/guest-event-details-client";

type PublicEvent = {
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  locationUrl?: string;
  companionPolicy?: CompanionPolicy;
  companionNotice?: string;
  allowCompanions: boolean;
  maxCompanionsPerGuest: number | null;
  allowOpenList: boolean;
  allowRsvpChanges: boolean;
  rsvpDeadline?: string | null;
};
type RSVPStatus = "confirmed" | "maybe" | "declined";

const responseOptions: {
  value: RSVPStatus;
  label: string;
  description: string;
}[] = [
  { value: "confirmed", label: "Vou", description: "" },
  { value: "maybe", label: "Talvez", description: "" },
  { value: "declined", label: "Não vou", description: "" },
];

export default function InvitationPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-background px-4">
          <p className="text-sm text-muted-foreground">Carregando convite...</p>
        </main>
      }
    >
      <InvitationContent />
    </Suspense>
  );
}

function InvitationContent() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const invitationToken = searchParams.get("token") ?? "";
  const loginReturnTo = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingGuestSession, setCheckingGuestSession] = useState(true);
  const [loggedIn, setLoggedIn] = useState(false);
  const [now, setNow] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [status, setStatus] = useState<RSVPStatus>("confirmed");
  const [companionCount, setCompanionCount] = useState(0);
  const [willBringCompanion, setWillBringCompanion] = useState(false);
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadGuestSession() {
      try {
        const response = await fetch("/api/guest/auth/session", {
          cache: "no-store",
        });
        if (response.status === 401) return;
        const account = (await response.json()) as
          | { name: string; phone: string | null }
          | { message?: string };
        if (!response.ok || !("phone" in account)) {
          throw new Error(
            !("phone" in account) && account.message
              ? account.message
              : "Não foi possível verificar sua conta.",
          );
        }
        if (active) {
          setName(account.name || "Convidado");
          setPhone(account.phone ?? "");
          setLoggedIn(true);
        }
      } catch (sessionError) {
        toast.error("Não foi possível verificar sua conta", {
          description:
            sessionError instanceof Error
              ? sessionError.message
              : "Tente novamente.",
        });
      } finally {
        if (active) setCheckingGuestSession(false);
      }
    }
    void loadGuestSession();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    async function loadEvent() {
      try {
        const response = await fetch(`/api/event/${id}`, { cache: "no-store" });
        if (response.status === 404) {
          setNotFound(true);
          return;
        }
        const data = (await response.json()) as
          | PublicEvent
          | { message?: string };
        if (!response.ok) {
          throw new Error(
            !("_id" in data) && data.message
              ? data.message
              : "Não foi possível carregar o convite.",
          );
        }
        setEvent(data as PublicEvent);
        setNow(Date.now());
      } catch (loadError) {
        toast.error("Não foi possível carregar o convite", {
          description:
            loadError instanceof Error ? loadError.message : "Tente novamente.",
        });
      } finally {
        setLoading(false);
      }
    }
    loadEvent();
  }, [id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const closed =
    now > 0 &&
    !!event?.rsvpDeadline &&
    new Date(event.rsvpDeadline).getTime() <= now;
  const companionNotice = event
    ? getCompanionNotice(event.companionPolicy, event.companionNotice)
    : null;

  async function submitResponse(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!event) return;
    setSaving(true);

    try {
      if (loggedIn && !phone) {
        const accountResponse = await fetch("/api/guest/account", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, phone }),
        });
        const accountResult = (await accountResponse.json()) as {
          message?: string;
        };
        if (!accountResponse.ok) {
          throw new Error(
            accountResult.message ?? "Não foi possível salvar seu telefone.",
          );
        }
      }

      const response = await fetch(`/api/rsvp/${event._id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          phone,
          status,
          companionCount:
            event.allowCompanions &&
            status === "confirmed" &&
            willBringCompanion
              ? companionCount
              : 0,
          invitationToken,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(
          data.message ?? "Não foi possível enviar sua resposta.",
        );
      }
      setSuccess(true);
      toast.success("Resposta registrada", {
        description: "Abrindo sua área para acompanhar os eventos.",
      });
      router.replace("/guest/dashboard");
    } catch (submitError) {
      toast.error("Não foi possível enviar sua resposta", {
        description:
          submitError instanceof Error
            ? submitError.message
            : "Tente novamente.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <p className="text-sm text-muted-foreground">Carregando convite...</p>
      </main>
    );
  }

  if (notFound || !event) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-2xl font-semibold">
            Convite não encontrado
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Confira se o link recebido está correto.
          </p>
          <Link
            className="mt-5 inline-flex text-sm font-semibold text-primary"
            href="/"
          >
            Voltar para a página inicial
          </Link>
        </div>
      </main>
    );
  }

  const responseClosed = isResponseClosed(event);

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-5xl">
        <PublicNavbar className="mb-6 border-b border-border/70 pb-4" />

        <div className="grid overflow-hidden rounded-[1.75rem] border border-border/70 bg-card shadow-xl shadow-primary/5 md:grid-cols-[1fr_0.9fr]">
          <div className="relative min-h-120 bg-muted md:min-h-full">
            <div
              aria-label={event.eventName}
              className="absolute inset-0 bg-cover bg-center"
              role="img"
              style={{ backgroundImage: `url("${event.image}")` }}
            />
            <div className="absolute inset-0 bg-linear-to-t from-black/100 via-black/5 to-black/8" />
            <span className="flex gap-1 absolute bottom-5 left-5 rounded-full border border-white/30 bg-green-700 px-3 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur-md">
              <CircleCheck size={18} /> Você está convidado
            </span>
            {/* <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:p-9">
              <p className="mt-3 flex gap-1 items-center text-sm md:text-md lg:text-lg text-white/85">
                <CalendarDays size={18} /> {formatEventDate(event.dateOfEvent)}{" "}
                · {event.timeOfEvent}
              </p>

              <p className="mt-1 flex gap-1 items-center text-xs md:text-md lg:text-lg text-white/85">
                <MapPin size={18} />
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
                  <span>
                    {event.addressOfEvent} · {event.city}, {event.state}
                  </span>
                )}
              </p>
            </div> */}
          </div>

          <section className="p-5 sm:p-8 lg:p-10">
            {success ? (
              <div className="flex h-full flex-col justify-center py-6">
                <span className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-xl text-emerald-700">
                  ✓
                </span>
                <h2 className="mt-5 font-heading text-2xl font-semibold">
                  Resposta recebida!
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Você pode consultar ou alterar sua resposta usando o telefone
                  informado.
                </p>
                <Link
                  className="mt-6 inline-flex h-11 items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground"
                  href="/presenca"
                >
                  Acessar minhas presenças
                </Link>
              </div>
            ) : !invitationToken ? (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/10 p-4 text-sm leading-6 text-amber-950">
                Este convite não tem um link válido. Peça ao organizador para
                compartilhar novamente o link atualizado.
              </div>
            ) : closed ? (
              <div className="flex h-full flex-col justify-center py-6">
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  Prazo encerrado
                </p>
                <h2 className="mt-3 font-heading text-2xl font-semibold">
                  As confirmações deste evento foram encerradas.
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  O prazo terminou em {formatDateTime(event.rsvpDeadline!)}.
                </p>
              </div>
            ) : (
              <>
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  Confirme sua presença
                </p>
                <h2 className="mt-2 font-heading text-2xl font-semibold tracking-tight">
                  {event.eventName}
                </h2>

                {/* INFORMAÇÕES DO EVENTO */}
                <div className="mt-5 grid gap-3 grid-cols-1">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
                      <CalendarDays className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Data
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {formatEventDate(event.dateOfEvent)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4">
                      <Clock3 className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Horário
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {event.timeOfEvent}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-red-500/10 p-4 sm:col-span-2">
                    <ClockExclamationPoint className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Alteração de resposta
                      </p>
                      {!event.allowRsvpChanges && event.rsvpDeadline && (
                        <>
                          <p className="mt-1 text-sm font-semibold">Você pode alterar sua resposta</p>
                          <p className="mt-1 text-sm leading-5 text-muted-foreground">
                            Até {' '}
                            <time dateTime={event.rsvpDeadline}>
                            {formatDateTime(event.rsvpDeadline)}
                          </time>.
                          </p>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-muted/30 p-4 sm:col-span-2">
                    <MapPin className="mt-0.5 size-5 shrink-0 text-primary" />
                    <div>
                      <p className="text-xs font-medium text-muted-foreground">
                        Endereço
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {event.locationUrl ? (
                          <a
                            className="underline decoration-primary/40 underline-offset-4 hover:text-primary"
                            href={event.locationUrl}
                            rel="noopener noreferrer"
                            target="_blank"
                          >
                            {event.addressOfEvent}
                          </a>
                        ) : (
                          event.addressOfEvent
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {event.city}, {event.state}
                      </p>
                    </div>
                  </div>
                  {event.allowCompanions && (
                    <div className="flex items-start gap-3 rounded-2xl border border-border/70 bg-amber-400/10 p-4 sm:col-span-2">
                      <UsersRound className="mt-0.5 size-5 shrink-0 text-primary" />
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">
                          Acompanhantes
                        </p>
                        <p className="mt-1 text-sm font-semibold">
                          {event.maxCompanionsPerGuest === 0
                            ? "Não permitidos"
                            : "Permitidos"}
                          {event.maxCompanionsPerGuest != null &&
                          event.maxCompanionsPerGuest > 0
                            ? ` · até ${event.maxCompanionsPerGuest} por convidado`
                            : ""}
                        </p>
                        {event.maxCompanionsPerGuest !== 0 &&
                          companionNotice && (
                            <div className="mt-2 text-muted-foreground">
                              <MarkdownContent content={companionNotice} />
                            </div>
                          )}
                      </div>
                    </div>
                  )}
                </div>

                <p className="mt-8 -mb-5 text-md leading-6 font-semibold">
                  {loggedIn
                    ? "Sua conta foi reconhecida, escolha sua resposta para o evento."
                    : "Informe seus dados para o organizador preparar tudo com carinho."}
                </p>

                {!event.allowOpenList && (
                  <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm leading-5 text-amber-900">
                    A lista pública está fechada. Este convite direto continua
                    válido para você responder ao evento.
                  </p>
                )}

                {event.allowCompanions && event.maxCompanionsPerGuest === 0 ? (
                  <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/5 px-4 py-3 text-sm leading-5 text-amber-900">
                    Este evento não permite acompanhantes.
                  </p>
                ) : event.allowCompanions && companionNotice ? (
                  <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-foreground">
                    <MarkdownContent content={companionNotice} />
                    {event.maxCompanionsPerGuest != null && (
                      <p className="mt-2 text-sm leading-5">
                        Limite: {event.maxCompanionsPerGuest} acompanhante(s)
                        por convidado.
                      </p>
                    )}
                  </div>
                ) : null}

                <form className="mt-6 space-y-5" onSubmit={submitResponse}>
                  {checkingGuestSession ? (
                    <p
                      className="rounded-xl border border-border/70 bg-muted/40 p-3 text-sm text-muted-foreground"
                      role="status"
                    >
                      Verificando se você já está conectado...
                    </p>
                  ) : loggedIn ? (
                    <div className="space-y-3">
                      <p className="flex items-center gap-1 rounded-xl border border-emerald-500/20 bg-green-300/30 p-3 text-md text-emerald-900">
                        <ShieldCheck /> Conectado como <strong>{name}</strong>
                        {phone ? ` · ${phone}` : ""}
                      </p>
                      {!phone && (
                        <label className="block space-y-2 text-sm font-medium">
                          Telefone com DDD para esta confirmação
                          <BrazilianPhoneInput
                            autoComplete="tel"
                            className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                            onChange={setPhone}
                            placeholder="(11) 99999-9999"
                            required
                            value={phone}
                          />
                          <span className="block text-xs font-normal text-muted-foreground">
                            Ele será salvo no seu perfil para contato e para
                            acessar suas confirmações pelo telefone.
                          </span>
                        </label>
                      )}
                    </div>
                  ) : (
                    <>
                      
                      <label className="block space-y-2 mt-10 text-sm font-medium">
                        Seu nome
                        <input
                          autoComplete="name"
                          className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                          onChange={(e) => setName(e.target.value)}
                          required
                          value={name}
                        />
                      </label>
                      <label className="block space-y-2 text-sm font-medium">
                        Telefone com DDD
                        <BrazilianPhoneInput
                          autoComplete="tel"
                          className="h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10"
                          onChange={setPhone}
                          placeholder="(11) 99999-9999"
                          required
                          value={phone}
                        />
                        <span className="flex gap-1 ml-1 text-xs font-normal text-muted-foreground">
                          <CircleExclamationPoint size={15} /> Use este mesmo
                          número para consultar suas confirmações depois.
                        </span>
                      </label>
                    </>
                  )}

                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">
                      Sua resposta
                    </legend>
                    <div className="grid grid-cols-3 gap-3">
                      {responseOptions.map((option) => (
                        <button
                          aria-pressed={status === option.value}
                          className={`rounded-xl border p-2.5 text-left transition ${
                            status === option.value
                              ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                              : "border-border hover:border-primary/30"
                          }`}
                          key={option.value}
                          onClick={() => setStatus(option.value)}
                          type="button"
                        >
                          <span className="block text-center text-md font-semibold">
                            {option.label}
                          </span>
                          {/* DESATIVADO */}
                          {/* <span className="mt-1 hidden text-[11px] leading-4 text-muted-foreground sm:block">
                            {option.description}
                          </span> */}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {event.allowCompanions && status === "confirmed" && (
                    <fieldset className="space-y-3">
                      <legend className="text-sm font-semibold">
                        Vai levar acompanhante?
                      </legend>
                      {event.maxCompanionsPerGuest === 0 ? (
                        <p
                          className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950"
                          role="alert"
                        >
                          {/* Este evento não permite acompanhantes. */}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3">
                          <label
                            className={`cursor-pointer rounded-xl border p-2.5 text-left transition focus-within:ring-2 focus-within:ring-primary/20 ${
                              willBringCompanion
                                ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                                : "border-border hover:border-primary/30"
                            }`}
                          >
                            <input
                              checked={willBringCompanion}
                              className="sr-only"
                              name="companion"
                              onChange={() => {
                                setWillBringCompanion(true);
                                setCompanionCount((count) =>
                                  Math.max(1, count),
                                );
                              }}
                              type="radio"
                            />
                            <span className="text-center block text-sm font-semibold">
                              Vou levar
                            </span>
                          </label>
                          <label
                            className={`cursor-pointer rounded-xl border p-2.5 text-left transition focus-within:ring-2 focus-within:ring-primary/20 ${
                              !willBringCompanion
                                ? "border-primary bg-primary/5 ring-2 ring-primary/10"
                                : "border-border hover:border-primary/30"
                            }`}
                          >
                            <input
                              checked={!willBringCompanion}
                              className="sr-only"
                              name="companion"
                              onChange={() => {
                                setWillBringCompanion(false);
                                setCompanionCount(0);
                              }}
                              type="radio"
                            />
                            <span className="text-center block text-sm font-semibold">
                              Não vou levar
                            </span>
                          </label>
                        </div>
                      )}

                      {willBringCompanion &&
                        event.maxCompanionsPerGuest !== 0 && (
                          <div className="flex items-center justify-between rounded-xl border border-border/70 bg-muted/40 p-3">
                            <div>
                              <p className="text-sm font-medium">
                                Quantas pessoas vão com você?
                              </p>
                              <p className="mt-0.5 text-xs text-muted-foreground">
                                Não inclua você na contagem.
                              </p>
                            </div>
                            <div
                              aria-label="Quantidade de acompanhantes"
                              className="flex items-center gap-3"
                            >
                              <button
                                aria-label="Diminuir acompanhantes"
                                className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-xl font-medium transition hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-40"
                                disabled={companionCount <= 1}
                                onClick={() =>
                                  setCompanionCount((count) =>
                                    Math.max(1, count - 1),
                                  )
                                }
                                type="button"
                              >
                                −
                              </button>
                              <output
                                aria-live="polite"
                                className="min-w-5 text-center text-base font-semibold"
                              >
                                {companionCount}
                              </output>
                              <button
                                aria-label="Adicionar acompanhante"
                                className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-xl font-medium transition hover:border-primary/40"
                                onClick={() =>
                                  setCompanionCount((count) => count + 1)
                                }
                                disabled={
                                  companionCount >=
                                  (event.maxCompanionsPerGuest ??
                                    Number.MAX_SAFE_INTEGER)
                                }
                                type="button"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        )}
                      {willBringCompanion &&
                        event.maxCompanionsPerGuest != null &&
                        event.maxCompanionsPerGuest > 0 &&
                        companionCount >= event.maxCompanionsPerGuest && (
                          <p
                            className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-sm text-amber-950"
                            role="alert"
                          >
                            Você chegou ao limite de{" "}
                            {event.maxCompanionsPerGuest} acompanhante(s)
                            permitido(s) neste evento.
                          </p>
                        )}
                    </fieldset>
                  )}

                  <button
                    className="h-12 w-full rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90 disabled:opacity-60"
                    disabled={saving || checkingGuestSession}
                    type="submit"
                  >
                    {saving ? "Enviando..." : "Enviar minha resposta"}
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
