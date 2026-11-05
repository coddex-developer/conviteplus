"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type RSVPStatus = "confirmed" | "maybe" | "declined";
type RSVP = {
  _id: string;
  name: string;
  phone: string;
  status: RSVPStatus;
  companionCount: number;
};
type AdminEvent = {
  _id: string;
  image: string;
  eventName: string;
  dateOfEvent: string;
  timeOfEvent: string;
  addressOfEvent: string;
  city: string;
  state: string;
  allowCompanions: boolean;
  rsvpDeadline?: string | null;
  confirmedPeople: number;
  responses: RSVP[];
};
type EventForm = Omit<AdminEvent, "_id" | "confirmedPeople" | "responses">;

const emptyForm: EventForm = {
  image: "",
  eventName: "",
  dateOfEvent: "",
  timeOfEvent: "",
  addressOfEvent: "",
  city: "",
  state: "",
  allowCompanions: false,
  rsvpDeadline: null,
};

const inputClass =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";
const statusLabels: Record<RSVPStatus, string> = {
  confirmed: "Confirmado",
  maybe: "Talvez",
  declined: "Não vai",
};

function toLocalDateTime(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function statusStyle(status: RSVPStatus) {
  if (status === "confirmed") return "bg-emerald-500/10 text-emerald-700";
  if (status === "maybe") return "bg-amber-500/10 text-amber-700";
  return "bg-muted text-muted-foreground";
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<EventForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [copiedId, setCopiedId] = useState("");

  const loadEvents = useCallback(async () => {
    const response = await fetch("/api/admin/events", { cache: "no-store" });
    if (response.status === 401) {
      router.replace("/admin/login");
      return;
    }
    const data = (await response.json()) as AdminEvent[] | { message?: string };
    if (!response.ok) {
      throw new Error(
        !Array.isArray(data) && data.message
          ? data.message
          : "Não foi possível carregar os eventos.",
      );
    }
    setEvents(data as AdminEvent[]);
    setNow(Date.now());
  }, [router]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEvents()
        .catch((loadError: unknown) => {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Erro ao carregar eventos.",
          );
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEvents]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const confirmedResponses = useMemo(
    () =>
      events.reduce(
        (total, event) =>
          total +
          event.responses.filter((response) => response.status === "confirmed")
            .length,
        0,
      ),
    [events],
  );
  const responseCount = useMemo(
    () => events.reduce((total, event) => total + event.responses.length, 0),
    [events],
  );

  function startCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(true);
    setNotice("");
  }

  function startEdit(event: AdminEvent) {
    setEditingId(event._id);
    setForm({
      image: event.image,
      eventName: event.eventName,
      dateOfEvent: event.dateOfEvent,
      timeOfEvent: event.timeOfEvent,
      addressOfEvent: event.addressOfEvent,
      city: event.city,
      state: event.state,
      allowCompanions: event.allowCompanions,
      rsvpDeadline: toLocalDateTime(event.rsvpDeadline),
    });
    setFormOpen(true);
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");

    const payload = {
      ...form,
      rsvpDeadline: form.rsvpDeadline
        ? new Date(form.rsvpDeadline).toISOString()
        : null,
    };

    try {
      const response = await fetch(
        editingId ? `/api/event/${editingId}` : "/api/event",
        {
          method: editingId ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível salvar o evento.");
      }
      await loadEvents();
      setFormOpen(false);
      setEditingId(null);
      setNotice(editingId ? "Evento atualizado." : "Evento criado com sucesso.");
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : "Não foi possível salvar o evento.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(event: AdminEvent) {
    if (!window.confirm(`Excluir o evento “${event.eventName}” e suas respostas?`)) {
      return;
    }
    setError("");
    try {
      const response = await fetch(`/api/event/${event._id}`, {
        method: "DELETE",
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível excluir o evento.");
      }
      await loadEvents();
      setNotice("Evento excluído.");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "Não foi possível excluir o evento.",
      );
    }
  }

  async function copyInvitation(eventId: string) {
    const url = `${window.location.origin}/convite/${eventId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(eventId);
      window.setTimeout(() => setCopiedId(""), 2000);
    } catch {
      setError("Não foi possível copiar o link neste navegador.");
    }
  }

  async function logout() {
    await fetch("/api/admin", { method: "DELETE" });
    router.replace("/admin/login");
  }

  function updateForm<K extends keyof EventForm>(key: K, value: EventForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/60 via-background to-background">
      <div className="mx-auto w-full max-w-7xl px-4 pb-14 pt-5 sm:px-6 sm:pt-8 lg:px-8">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border/70 pb-5">
          <Link className="flex items-center gap-3" href="/">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground shadow-sm shadow-primary/20">
              C+
            </span>
            <span className="font-heading text-lg font-semibold tracking-tight">
              ConvitePlus
            </span>
            <span className="hidden rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary sm:inline-flex">
              PAINEL
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              className="rounded-xl px-3 py-2 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground"
              href="/"
            >
              Ver página pública
            </Link>
            <button
              className="rounded-xl border border-border/80 bg-card px-3.5 py-2 text-sm font-medium transition hover:border-primary/30 hover:text-primary"
              onClick={logout}
              type="button"
            >
              Sair
            </button>
          </div>
        </header>

        <section className="flex flex-col gap-5 pt-9 sm:flex-row sm:items-end sm:justify-between sm:pt-12">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.2em] text-primary uppercase">
              Seu espaço de celebração
            </p>
            <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
              Olá, organizador
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground sm:text-base">
              Acompanhe seus eventos, convites e confirmações em um só lugar.
            </p>
          </div>
          <button
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-lg shadow-primary/15 transition hover:opacity-90"
            onClick={startCreate}
            type="button"
          >
            <span aria-hidden="true" className="text-lg leading-none">+</span>
            Criar evento
          </button>
        </section>

        {(error || notice) && (
          <div
            aria-live="polite"
            className={`mt-6 rounded-xl border px-4 py-3 text-sm ${
              error
                ? "border-destructive/20 bg-destructive/5 text-destructive"
                : "border-emerald-500/20 bg-emerald-500/5 text-emerald-700"
            }`}
            role={error ? "alert" : "status"}
          >
            {error || notice}
          </div>
        )}

        <section
          aria-label="Resumo dos eventos"
          className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-3"
        >
          {[
            { label: "Eventos criados", value: events.length, detail: "No seu painel" },
            { label: "Respostas recebidas", value: responseCount, detail: "Em todos os eventos" },
            { label: "Confirmações", value: confirmedResponses, detail: "Convidados que vão" },
          ].map((stat, index) => (
            <article
              className="rounded-2xl border border-border/70 bg-card/90 p-5 shadow-sm shadow-primary/[0.03] sm:p-6"
              key={stat.label}
            >
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                <span
                  className={`flex size-9 items-center justify-center rounded-xl text-sm font-bold ${
                    index === 0
                      ? "bg-primary/10 text-primary"
                      : index === 1
                        ? "bg-amber-500/10 text-amber-700"
                        : "bg-emerald-500/10 text-emerald-700"
                  }`}
                >
                  {index === 0 ? "✦" : index === 1 ? "↗" : "✓"}
                </span>
              </div>
              <p className="mt-3 font-heading text-3xl font-semibold tracking-tight">
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>
            </article>
          ))}
        </section>

        {formOpen && (
          <section className="mt-8 overflow-hidden rounded-2xl border border-primary/15 bg-card shadow-xl shadow-primary/5">
            <div className="flex items-start justify-between gap-4 border-b border-border/70 px-5 py-5 sm:px-7">
              <div>
                <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                  {editingId ? "Atualizar informações" : "Novo convite"}
                </p>
                <h2 className="mt-1 font-heading text-xl font-semibold">
                  {editingId ? "Editar evento" : "Conte sobre o evento"}
                </h2>
              </div>
              <button
                aria-label="Fechar formulário"
                className="flex size-9 items-center justify-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted"
                onClick={() => setFormOpen(false)}
                type="button"
              >
                ×
              </button>
            </div>
            <form className="space-y-6 p-5 sm:p-7" onSubmit={handleSave}>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-2 text-sm font-medium">
                  Nome do evento
                  <input className={inputClass} onChange={(e) => updateForm("eventName", e.target.value)} required value={form.eventName} />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  URL da imagem
                  <input className={inputClass} onChange={(e) => updateForm("image", e.target.value)} placeholder="https://..." required type="url" value={form.image} />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Data do evento
                  <input className={inputClass} onChange={(e) => updateForm("dateOfEvent", e.target.value)} required type="date" value={form.dateOfEvent} />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Horário
                  <input className={inputClass} onChange={(e) => updateForm("timeOfEvent", e.target.value)} required type="time" value={form.timeOfEvent} />
                </label>
                <label className="space-y-2 text-sm font-medium sm:col-span-2">
                  Endereço
                  <input className={inputClass} onChange={(e) => updateForm("addressOfEvent", e.target.value)} required value={form.addressOfEvent} />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Cidade
                  <input className={inputClass} onChange={(e) => updateForm("city", e.target.value)} required value={form.city} />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Estado
                  <input className={inputClass} maxLength={2} onChange={(e) => updateForm("state", e.target.value.toUpperCase())} placeholder="SP" required value={form.state} />
                </label>
                <label className="space-y-2 text-sm font-medium">
                  Fechamento das confirmações
                  <input
                    className={inputClass}
                    onChange={(e) => updateForm("rsvpDeadline", e.target.value)}
                    type="datetime-local"
                    value={form.rsvpDeadline ?? ""}
                  />
                  <span className="block text-xs font-normal text-muted-foreground">
                    Opcional. Depois desse horário, as respostas não poderão ser alteradas.
                  </span>
                </label>
              </div>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border/70 bg-muted/30 p-4">
                <input
                  checked={form.allowCompanions}
                  className="mt-0.5 size-4 accent-primary"
                  onChange={(e) => updateForm("allowCompanions", e.target.checked)}
                  type="checkbox"
                />
                <span>
                  <span className="block text-sm font-semibold">Permitir acompanhantes</span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    O convidado poderá informar quantas pessoas irão com ele, sem cadastrar nomes.
                  </span>
                </span>
              </label>

              <div className="flex flex-col-reverse gap-3 border-t border-border/70 pt-5 sm:flex-row sm:justify-end">
                <button
                  className="h-11 rounded-xl border border-border px-5 text-sm font-medium transition hover:bg-muted"
                  onClick={() => setFormOpen(false)}
                  type="button"
                >
                  Cancelar
                </button>
                <button
                  className="h-11 rounded-xl bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                  disabled={saving}
                  type="submit"
                >
                  {saving ? "Salvando..." : editingId ? "Salvar alterações" : "Criar evento"}
                </button>
              </div>
            </form>
          </section>
        )}

        <section aria-labelledby="events-title" className="pt-10">
          <div className="mb-5 flex items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
                Visão geral
              </p>
              <h2 className="mt-1 font-heading text-2xl font-semibold" id="events-title">
                Seus eventos
              </h2>
            </div>
            <span className="text-sm text-muted-foreground">
              {events.length} {events.length === 1 ? "evento" : "eventos"}
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-border/70 bg-card p-10 text-center text-sm text-muted-foreground">
              Carregando seu painel...
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 px-5 py-14 text-center">
              <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-xl text-primary">
                ✦
              </span>
              <h3 className="mt-4 font-heading text-lg font-semibold">Seu próximo evento começa aqui</h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                Crie seu primeiro convite e compartilhe o link com seus convidados.
              </p>
              <button
                className="mt-5 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
                onClick={startCreate}
                type="button"
              >
                Criar meu primeiro evento
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {events.map((event) => {
                const deadlinePassed =
                  now > 0 &&
                  event.rsvpDeadline !== null &&
                  event.rsvpDeadline !== undefined &&
                  new Date(event.rsvpDeadline).getTime() <= now;
                return (
                  <article
                    className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm shadow-primary/[0.03]"
                    key={event._id}
                  >
                    <div className="grid lg:grid-cols-[250px_1fr]">
                      <div
                        aria-label={event.eventName}
                        className="min-h-44 bg-muted bg-cover bg-center lg:min-h-full"
                        role="img"
                        style={{ backgroundImage: `url("${event.image}")` }}
                      />
                      <div className="min-w-0 p-5 sm:p-6">
                        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0">
                            <div className="mb-2 flex flex-wrap items-center gap-2">
                              <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${deadlinePassed ? "bg-muted text-muted-foreground" : "bg-emerald-500/10 text-emerald-700"}`}>
                                {deadlinePassed ? "Inscrições encerradas" : "Ativo"}
                              </span>
                              {event.allowCompanions && (
                                <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">
                                  Acompanhantes permitidos
                                </span>
                              )}
                            </div>
                            <h3 className="truncate font-heading text-xl font-semibold tracking-tight">
                              {event.eventName}
                            </h3>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {event.dateOfEvent} · {event.timeOfEvent} · {event.city}, {event.state}
                            </p>
                            <p className="mt-1 truncate text-sm text-muted-foreground">{event.addressOfEvent}</p>
                          </div>
                          <div className="flex shrink-0 flex-wrap gap-2">
                            <button
                              className="rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2 text-sm font-semibold text-primary transition hover:bg-primary/10"
                              onClick={() => copyInvitation(event._id)}
                              type="button"
                            >
                              {copiedId === event._id ? "Link copiado!" : "Copiar convite"}
                            </button>
                            <button
                              className="rounded-xl border border-border px-3.5 py-2 text-sm font-medium transition hover:bg-muted"
                              onClick={() => startEdit(event)}
                              type="button"
                            >
                              Editar
                            </button>
                            <button
                              className="rounded-xl border border-destructive/20 px-3.5 py-2 text-sm font-medium text-destructive transition hover:bg-destructive/5"
                              onClick={() => handleDelete(event)}
                              type="button"
                            >
                              Excluir
                            </button>
                          </div>
                        </div>

                        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <div className="rounded-xl bg-muted/60 p-3">
                            <p className="text-xs text-muted-foreground">Pessoas confirmadas</p>
                            <p className="mt-1 font-heading text-xl font-semibold">{event.confirmedPeople}</p>
                          </div>
                          <div className="rounded-xl bg-muted/60 p-3">
                            <p className="text-xs text-muted-foreground">Respostas</p>
                            <p className="mt-1 font-heading text-xl font-semibold">{event.responses.length}</p>
                          </div>
                          <div className="rounded-xl bg-muted/60 p-3">
                            <p className="text-xs text-muted-foreground">Talvez</p>
                            <p className="mt-1 font-heading text-xl font-semibold">
                              {event.responses.filter((response) => response.status === "maybe").length}
                            </p>
                          </div>
                          <div className="rounded-xl bg-muted/60 p-3">
                            <p className="text-xs text-muted-foreground">Prazo</p>
                            <p className="mt-1 truncate text-sm font-semibold">
                              {event.rsvpDeadline
                                ? new Date(event.rsvpDeadline).toLocaleString("pt-BR", {
                                    dateStyle: "short",
                                    timeStyle: "short",
                                  })
                                : "Sem prazo"}
                            </p>
                          </div>
                        </div>

                        <details className="group mt-5 border-t border-border/70 pt-4">
                          <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
                            <span>Respostas dos convidados ({event.responses.length})</span>
                            <span className="text-xs font-medium text-primary group-open:rotate-180">⌄</span>
                          </summary>
                          {event.responses.length === 0 ? (
                            <p className="pt-4 text-sm text-muted-foreground">
                              Ainda não há respostas. Compartilhe o link do convite para começar.
                            </p>
                          ) : (
                            <div className="mt-3 divide-y divide-border/70">
                              {event.responses.map((response) => (
                                <div
                                  className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
                                  key={response._id}
                                >
                                  <div>
                                    <p className="text-sm font-semibold">{response.name}</p>
                                    <p className="mt-0.5 text-xs text-muted-foreground">
                                      {response.phone}
                                      {response.companionCount > 0 &&
                                        ` · +${response.companionCount} acompanhante${response.companionCount === 1 ? "" : "s"}`}
                                    </p>
                                  </div>
                                  <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyle(response.status)}`}>
                                    {statusLabels[response.status]}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </details>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
