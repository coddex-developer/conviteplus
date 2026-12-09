import "@/components/ui/fixed-surfaces.css";
import { BrandLogo } from "@/components/brand-logo";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin, UsersRound } from "lucide-react";
import { PrintButton } from "@/components/organizer/print-button";
import { organizerGuestPage } from "@/lib/organizer-attendance";
import { requireOrganizerPage } from "@/lib/organizer-page";
import { getBillingEntitlements, isEventPublicationActive } from "@/lib/billing";
import { formatEventDate } from "@/lib/date-format";
import { getOrganizerEvent } from "@/lib/organizer-events";

const labels = { pending: "Pendente", confirmed: "Confirmado", maybe: "Talvez", declined: "Não vai" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [scope, { id }] = await Promise.all([requireOrganizerPage(), params]);
  if (!/^[a-f0-9]{24}$/i.test(id)) notFound();
  const event = await getOrganizerEvent(scope, id);
  if (!event) notFound();
  const entitlements = await getBillingEntitlements(scope.organizationId, event._id);
  const paid = ["active", "cancellation_scheduled"].includes(entitlements.subscriptionStatus)
    || Boolean(event.billingGrant && await isEventPublicationActive(event));
  if (!paid) notFound();

  let page = await organizerGuestPage(scope, id);
  if (!page) notFound();
  const guests = [...page.guests];
  const legacy = [...page.legacy];
  while (page.nextCursor) {
    page = await organizerGuestPage(scope, id, page.nextCursor);
    if (!page) notFound();
    guests.push(...page.guests);
  }
  const confirmed = guests.filter(({ status }) => status === "confirmed").length + legacy.length;
  const maybe = guests.filter(({ status }) => status === "maybe").length;
  const pending = guests.filter(({ status }) => status === "pending").length;
  const declined = guests.filter(({ status }) => status === "declined").length;
  const companions = guests.reduce((total, guest) =>
    total + (guest.status === "confirmed" ? guest.companionCount : 0), 0);
  const base = `/organizador/eventos/${id}`;

  return (
    <main className="min-h-screen bg-app-canvas px-3 py-6 sm:px-6 print:bg-white print:p-0">
      <div className="mx-auto mb-4 flex max-w-[210mm] items-center justify-between gap-3 print:hidden">
        <Link href={`${base}/convidados`} className="text-sm font-medium text-app-ink-muted underline underline-offset-4">← Voltar à lista</Link>
        <PrintButton />
      </div>
      <article className="cp-print-palette mx-auto min-h-[297mm] w-full max-w-[210mm] bg-white text-app-ink shadow-app-lg print:min-h-0 print:max-w-none print:shadow-none">
        <header className="bg-app-brand px-8 py-9 text-app-brand-fg print:bg-[var(--cp-print-brand)]">
          <div className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-2 font-heading text-lg font-semibold"><BrandLogo width={40} height={40} icon alt="" className="size-10 rounded-lg" />ConvitePlus</span>
            <span className="rounded-full border border-white/25 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em]">Lista do evento</span>
          </div>
          <p className="mt-8 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/80">
            <CalendarDays className="size-4" /> {formatEventDate(event.dateOfEvent)} · {event.timeOfEvent}
          </p>
          <h1 className="mt-2 font-heading text-3xl font-semibold">{event.eventName}</h1>
          <p className="mt-2 inline-flex items-center gap-2 text-sm text-white/85"><MapPin className="size-4" />{event.addressOfEvent} · {event.city}, {event.state}</p>
        </header>

        <section className="grid grid-cols-2 gap-3 px-8 py-6 sm:grid-cols-4">
          {[
            ["Na lista", guests.length + legacy.length],
            ["Confirmados", confirmed],
            ["Pendentes", pending],
            ["Talvez", maybe],
          ].map(([label, value]) => (
            <div key={label} className="rounded-xl border border-app-line bg-app-surface-muted p-3.5">
              <p className="text-[10px] font-bold uppercase tracking-wide text-app-ink-muted">{label}</p>
              <p className="mt-1 font-heading text-2xl font-semibold">{value}</p>
            </div>
          ))}
        </section>

        <section className="px-8 pb-8">
          <div className="mb-3 flex items-end justify-between border-b border-app-line pb-3">
            <div>
              <h2 className="font-heading text-lg font-semibold">Convidados</h2>
              <p className="mt-0.5 text-xs text-app-ink-muted">Lista completa, sem limite da paginação da tela.</p>
            </div>
            <p className="text-xs text-app-ink-muted">{guests.length + legacy.length} registro(s)</p>
          </div>
          <div className="divide-y divide-app-line">
            {guests.map((guest, index) => (
              <div key={guest.id} className="flex items-center justify-between gap-4 py-2.5 print:break-inside-avoid">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="w-7 text-right text-[11px] tabular-nums text-app-ink-muted">{String(index + 1).padStart(2, "0")}</span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{guest.name}</p>
                    {guest.phone && <p className="mt-0.5 text-[10px] text-app-ink-muted">{guest.phone}</p>}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {guest.status === "confirmed" && guest.companionCount > 0 && <span className="text-[10px] text-app-ink-muted">+{guest.companionCount}</span>}
                  <span className="rounded-full bg-app-surface-muted px-2.5 py-1 text-[10px] font-semibold">{labels[guest.status]}</span>
                </div>
              </div>
            ))}
            {legacy.map((name, index) => (
              <div key={`legacy-${index}`} className="flex items-center justify-between py-2.5 print:break-inside-avoid">
                <p className="text-sm font-medium"><span className="mr-3 text-[11px] text-app-ink-muted">{String(guests.length + index + 1).padStart(2, "0")}</span>{name}</p>
                <span className="rounded-full bg-app-surface-muted px-2.5 py-1 text-[10px] font-semibold">Confirmado</span>
              </div>
            ))}
          </div>
        </section>

        <footer className="mx-8 border-t-2 border-app-brand/20 py-5">
          <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-app-brand-ink"><UsersRound className="size-4" /> Resumo final</p>
          <p className="mt-1 font-heading text-lg font-semibold">{confirmed + companions} pessoa(s) confirmada(s)</p>
          <p className="mt-0.5 text-xs text-app-ink-muted">Inclui {companions} acompanhante(s). {declined} recusa(s).</p>
        </footer>
      </article>
      <style>{`
        @page { size: A4; margin: 14mm; }
        @media print {
          html, body { background: var(--cp-print-paper) !important; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>
    </main>
  );
}
