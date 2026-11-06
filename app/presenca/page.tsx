"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { toast } from "sonner";

type RSVPStatus = "pending" | "confirmed" | "maybe" | "declined";
type LinkedRSVP = {
  _id: string;
  eventId: string;
  name: string;
  status: RSVPStatus;
  companionCount: number;
  event: {
    eventName: string;
    dateOfEvent: string;
    timeOfEvent: string;
    city: string;
    state: string;
    allowCompanions: boolean;
    allowRsvpChanges: boolean;
    allowOpenList: boolean;
    rsvpDeadline?: string | null;
  };
};

const statusLabels: Record<RSVPStatus, string> = {
  pending: "Pendente",
  confirmed: "Vou",
  maybe: "Talvez",
  declined: "Não vou",
};
const inputClass =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

export default function MyAttendancePage() {
  const [phone, setPhone] = useState("");
  const [responses, setResponses] = useState<LinkedRSVP[]>([]);
  const [now, setNow] = useState(0);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState("");

  async function findResponses(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    try {
      const response = await fetch("/api/rsvp/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone }),
      });
      const data = (await response.json()) as LinkedRSVP[] | { message?: string };
      if (!response.ok || !Array.isArray(data)) {
        throw new Error(
          !Array.isArray(data) && data.message
            ? data.message
            : "Não foi possível buscar suas respostas.",
        );
      }
      setResponses(data);
      setNow(Date.now());
      setSearched(true);
      toast.success("Busca concluída", {
        description: `${data.length} ${data.length === 1 ? "resposta encontrada" : "respostas encontradas"}.`,
      });
    } catch (searchError) {
      toast.error("Não foi possível buscar suas respostas", {
        description:
          searchError instanceof Error ? searchError.message : "Tente novamente.",
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  async function updateResponse(responseItem: LinkedRSVP, status: RSVPStatus) {
    setSavingId(responseItem._id);
    try {
      const response = await fetch(`/api/rsvp/${responseItem.eventId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          status,
          companionCount:
            status === "confirmed" && responseItem.event.allowCompanions
              ? responseItem.companionCount
              : 0,
        }),
      });
      const data = (await response.json()) as { message?: string };
      if (!response.ok) {
        throw new Error(data.message ?? "Não foi possível atualizar sua resposta.");
      }
      setResponses((current) =>
        current.map((item) =>
          item._id === responseItem._id
            ? {
                ...item,
                status,
                companionCount: item.companionCount,
              }
              : item,
        ),
      );
      toast.success("Resposta atualizada");
    } catch (updateError) {
      toast.error("Não foi possível atualizar sua resposta", {
        description:
          updateError instanceof Error ? updateError.message : "Tente novamente.",
      });
    } finally {
      setSavingId("");
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-rose-100/70 via-background to-background px-4 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl">
        <header className="mb-8 flex items-center justify-between border-b border-border/70 pb-4">
          <Link className="flex items-center gap-3" href="/">
            <span className="flex size-10 items-center justify-center rounded-2xl bg-primary text-sm font-bold text-primary-foreground">
              C+
            </span>
            <span className="font-heading text-lg font-semibold">ConvitePlus</span>
          </Link>
          <Link className="text-sm font-medium text-muted-foreground hover:text-primary" href="/">
            Ver eventos
          </Link>
        </header>

        <section className="rounded-[1.75rem] border border-border/70 bg-card p-5 shadow-xl shadow-primary/5 sm:p-9">
          <p className="text-xs font-semibold tracking-[0.16em] text-primary uppercase">
            Área do convidado
          </p>
          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight">
            Minhas presenças
          </h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-muted-foreground">
            Informe o telefone usado nos convites para consultar suas respostas e atualizar sua decisão.
          </p>

          <form className="mt-6 flex flex-col gap-3 sm:flex-row" onSubmit={findResponses}>
            <label className="sr-only" htmlFor="phone">Telefone com DDD</label>
            <input
              autoComplete="tel"
              className={inputClass}
              id="phone"
              inputMode="tel"
              onChange={(event) => setPhone(event.target.value)}
              placeholder="Telefone com DDD"
              required
              type="tel"
              value={phone}
            />
            <button
              className="h-11 shrink-0 rounded-xl bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
              disabled={loading}
              type="submit"
            >
              {loading ? "Buscando..." : "Buscar eventos"}
            </button>
          </form>

          {searched && responses.length === 0 && (
            <div className="mt-7 rounded-2xl border border-dashed border-border px-5 py-10 text-center">
              <h2 className="font-heading text-lg font-semibold">Nenhuma resposta encontrada</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                Confira o telefone e tente novamente. Ele deve ser o mesmo informado no convite.
              </p>
            </div>
          )}

          {responses.length > 0 && (
            <div className="mt-7 space-y-4">
              {responses.map((item) => {
                const closed =
                  now > 0 &&
                  !!item.event.rsvpDeadline &&
                  new Date(item.event.rsvpDeadline).getTime() <= now;
                const changesDisabled =
                  !item.event.allowRsvpChanges && item.status !== "pending";
                return (
                  <article
                    className="rounded-2xl border border-border/70 bg-background/70 p-4 sm:p-5"
                    key={item._id}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <h2 className="font-heading text-lg font-semibold">{item.event.eventName}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                          {formatEventDate(item.event.dateOfEvent)} · {item.event.timeOfEvent} · {item.event.city}, {item.event.state}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Resposta de {item.name}
                          {item.companionCount > 0 &&
                            ` · ${item.companionCount} acompanhante${item.companionCount === 1 ? "" : "s"}`}
                        </p>
                      </div>
                      <span className="w-fit rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
                        {statusLabels[item.status]}
                      </span>
                    </div>

                    <div className="mt-4 flex flex-col gap-3 border-t border-border/70 pt-4 sm:flex-row sm:items-center sm:justify-between">
                      <label className="flex items-center gap-3 text-sm font-medium">
                        Alterar resposta
                        <select
                          className="h-10 rounded-xl border border-input bg-card px-3 text-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/10"
                          disabled={closed || changesDisabled || savingId === item._id}
                          onChange={(event) =>
                            updateResponse(item, event.target.value as RSVPStatus)
                          }
                          value={item.status}
                        >
                          {item.status === "pending" && (
                            <option value="pending">Pendente</option>
                          )}
                          <option value="confirmed">Vou</option>
                          <option value="maybe">Talvez</option>
                          <option value="declined">Não vou</option>
                        </select>
                      </label>
                      <span className="text-xs text-muted-foreground">
                        {closed
                          ? "Prazo de confirmação encerrado"
                          : changesDisabled
                            ? "O organizador desativou alterações"
                          : item.event.rsvpDeadline
                            ? `Até ${formatDateTime(item.event.rsvpDeadline)}`
                            : "Sem prazo de encerramento"}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-muted-foreground">
          O acesso é feito pelo telefone informado, sem código de verificação.
          <br />
          <Link className="font-medium text-primary hover:underline" href="/">
            Voltar para a página inicial
          </Link>
        </p>
      </div>
    </main>
  );
}
