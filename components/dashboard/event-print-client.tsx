"use client";

import "@/components/ui/fixed-surfaces.css";
import { ControlButton } from "@/components/ui/controls";
import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { EventDetails, GuestStatus } from "@/lib/event-management-types";
import { formatDateTime, formatEventDate } from "@/lib/date-format";
import { PageSpinner } from "@/components/ui/page-spinner";

const statusLabels: Record<GuestStatus, string> = {
  pending: "Pendente",
  confirmed: "Confirmado",
  maybe: "Talvez",
  declined: "Não vai",
};

type Props = { eventId: string };

export function EventPrintClient({ eventId }: Props) {
  const [details, setDetails] = useState<EventDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [generatedAt, setGeneratedAt] = useState("");

  const loadDetails = useCallback(async () => {
    const firstPageResponse = await fetch(
      `/api/dashboard/events/${eventId}?page=1`,
      { cache: "no-store" },
    );
    const firstPage = (await firstPageResponse.json()) as
      | EventDetails
      | { message?: string };
    if (!firstPageResponse.ok || !("event" in firstPage)) {
      throw new Error(
        !("event" in firstPage) && firstPage.message
          ? firstPage.message
          : "Não foi possível carregar a lista.",
      );
    }

    const guests = [...firstPage.guests];
    for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
      const response = await fetch(
        `/api/dashboard/events/${eventId}?page=${page}`,
        { cache: "no-store" },
      );
      const data = (await response.json()) as
        | EventDetails
        | { message?: string };
      if (!response.ok || !("event" in data)) {
        throw new Error(
          !("event" in data) && data.message
            ? data.message
            : `Não foi possível carregar a página ${page} da lista.`,
        );
      }
      guests.push(...data.guests);
    }
    setDetails({ ...firstPage, guests });
    setGeneratedAt(
      new Intl.DateTimeFormat("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(new Date()),
    );
  }, [eventId]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadDetails()
        .catch((error: unknown) => {
          toast.error("Não foi possível preparar a lista", {
            description:
              error instanceof Error ? error.message : "Tente novamente.",
          });
        })
        .finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadDetails]);

  if (loading) {
    return <PageSpinner label="Preparando lista de impressão" />;
  }

  if (!details) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4">
        <section className="rounded-2xl border border-border bg-card p-8 text-center">
          <h1 className="font-heading text-xl font-semibold">Lista indisponível</h1>
          <Link
            className="mt-4 inline-flex text-sm font-semibold text-primary"
            href={`/admin/eventos/${eventId}`}
          >
            Voltar ao evento
          </Link>
        </section>
      </main>
    );
  }

  const { event, guests, stats } = details;
  const confirmedCompanions = guests.reduce(
    (total, guest) =>
      total + (guest.status === "confirmed" ? guest.companionCount : 0),
    0,
  );

  return (
    <main className="min-h-screen bg-muted/50 px-3 py-6 sm:px-6 print:bg-white print:p-0">
      <div className="print-toolbar mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3 print:hidden">
        <Link
          className="text-sm font-medium text-muted-foreground hover:text-primary"
          href={`/admin/eventos/${eventId}`}
        >
          ← Voltar ao evento
        </Link>
        <ControlButton
          className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm"
          onClick={() => window.print()}
          type="button"
        >
          Imprimir / Salvar em PDF
        </ControlButton>
      </div>

      <article className="cp-print-palette print-sheet mx-auto flex min-h-[297mm] w-full max-w-[210mm] flex-col overflow-hidden bg-white text-app-ink shadow-xl shadow-app-ink/10 print:min-h-0 print:max-w-none print:shadow-none">
        <header className="relative overflow-hidden bg-primary px-7 py-8 text-white sm:px-10 sm:py-10 print:px-0 print:py-8 print:pl-0 print:pr-0">
          <div className="absolute -top-20 -right-12 size-64 rounded-full border border-white/15" />
          <div className="absolute -right-10 -bottom-40 size-72 rounded-full border border-white/15" />
          <div className="relative flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-white/15 font-heading text-lg font-bold"><BrandLogo width={44} height={44} icon alt="" className="size-full rounded-md p-1" /></span>
              <span className="font-heading text-lg font-semibold">ConvitePlus</span>
            </div>
            <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[10px] font-semibold tracking-[0.16em] uppercase">
              Lista do evento
            </span>
          </div>
          <div className="relative mt-8">
            <p className="text-xs font-semibold tracking-[0.16em] text-white/75 uppercase">
              {formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}
            </p>
            <h1 className="mt-2 font-heading text-3xl font-semibold leading-tight">
              {event.eventName}
            </h1>
            <p className="mt-2 text-sm text-white/85">
              {event.addressOfEvent} · {event.city}, {event.state}
            </p>
            {event.rsvpDeadline && (
              <p className="mt-2 text-xs text-white/75">
                Confirmações até {formatDateTime(event.rsvpDeadline)}
              </p>
            )}
          </div>
        </header>

        <section className="grid grid-cols-2 gap-3 px-7 py-6 sm:grid-cols-4 sm:px-10 print:grid-cols-4 print:px-0">
          {[
            { label: "Na lista", value: stats.total, tone: "text-app-ink" },
            { label: "Confirmaram", value: stats.confirmed, tone: "text-app-success-ink" },
            { label: "Pendentes", value: stats.pending, tone: "text-app-warning-ink" },
            { label: "Talvez", value: stats.maybe, tone: "text-app-brand-ink" },
          ].map((item) => (
            <div className="rounded-xl border border-app-line bg-app-surface-muted p-3.5" key={item.label}>
              <p className="text-[10px] font-semibold tracking-wide text-app-ink-muted uppercase">
                {item.label}
              </p>
              <p className={`mt-1 font-heading text-2xl font-semibold ${item.tone}`}>
                {item.value}
              </p>
            </div>
          ))}
        </section>

        <section className="flex-1 px-7 pb-5 sm:px-10 print:px-0">
          <div className="mb-3 flex items-end justify-between border-b border-app-line pb-3">
            <div>
              <h2 className="font-heading text-lg font-semibold">Convidados</h2>
              <p className="mt-0.5 text-xs text-app-ink-muted">
                Status individual e acompanhantes informados
              </p>
            </div>
            <p className="text-xs font-medium text-app-ink-muted">
              {guests.length} {guests.length === 1 ? "registro" : "registros"}
            </p>
          </div>

          <div className="divide-y divide-app-line">
            {guests.map((guest, index) => (
              <div
                className="flex items-center justify-between gap-4 py-2.5"
                key={guest._id}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-6 shrink-0 text-right text-[11px] tabular-nums text-app-ink-muted">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{guest.name}</p>
                    {guest.phone && (
                      <p className="mt-0.5 text-[10px] text-app-ink-muted">{guest.phone}</p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {guest.status === "confirmed" && guest.companionCount > 0 && (
                    <span className="text-[10px] text-app-ink-muted">
                      +{guest.companionCount}
                    </span>
                  )}
                  <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                    guest.status === "confirmed"
                      ? "bg-app-success-soft text-app-success-ink"
                      : guest.status === "pending"
                        ? "bg-app-warning-soft text-app-warning-ink"
                        : guest.status === "maybe"
                          ? "bg-app-brand-soft text-app-brand-ink"
                          : "bg-app-surface-muted text-app-ink-muted"
                  }`}>
                    {statusLabels[guest.status]}
                  </span>
                </div>
              </div>
            ))}
            {guests.length === 0 && (
              <p className="py-10 text-center text-sm text-app-ink-muted">
                Nenhum convidado cadastrado.
              </p>
            )}
          </div>
        </section>

        <footer className="print-footer mx-7 mt-5 border-t-2 border-primary/20 py-5 sm:mx-10 print:mx-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.16em] text-primary uppercase">
                Resumo final
              </p>
              <p className="mt-1 font-heading text-lg font-semibold">
                {stats.confirmedPeople} {stats.confirmedPeople === 1 ? "pessoa confirmada" : "pessoas confirmadas"}
              </p>
              <p className="mt-0.5 text-xs text-app-ink-muted">
                Inclui {confirmedCompanions} {confirmedCompanions === 1 ? "acompanhante confirmado" : "acompanhantes confirmados"}.
              </p>
            </div>
            <p className="text-[10px] text-app-ink-muted">
              Gerado pelo ConvitePlus · {generatedAt}
            </p>
          </div>
        </footer>
      </article>

      <style jsx global>{`
        @page {
          size: A4;
          margin: 14mm;
        }

        @media print {
          html,
          body {
            background: var(--cp-print-paper) !important;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          .print-sheet {
            width: 100%;
            min-height: 269mm;
            break-after: auto;
          }
        }
      `}</style>
    </main>
  );
}
