import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { formatDateTime } from "@/lib/date-format";
import { getOrganizerPageEvent } from "@/lib/organizer-page";
import EmailNotificationDB from "@/models/EmailNotificationDB";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ estado?: string; antes?: string }>;
};

const PAGE_SIZE = 25;
const statuses = {
  sent: ["Aceito pelo provedor", "success"],
  failed: ["Falhou", "danger"],
  skipped: ["Ignorado", "warning"],
  unknown: ["Sem confirmação", "warning"],
  pending: ["Pendente", "warning"],
  processing: ["Em envio", "warning"],
} as const;
const types: Record<string, string> = {
  confirmed_reminder: "Lembrete de evento próximo",
  maybe_reminder: "Lembrete de confirmação",
  maybe_final_reminder: "Lembrete final de confirmação",
  declined_followup: "Convite ainda disponível",
  broadcast: "Aviso do evento",
};

async function History({ params, searchParams }: Props) {
  const { id } = await params;
  const { estado, antes } = await searchParams;
  // A propriedade do evento é verificada primeiro; o histórico é consultado sempre por eventId.
  const event = await getOrganizerPageEvent(id);
  const status = estado && estado in statuses ? estado : undefined;
  const before = antes && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const rows = await EmailNotificationDB.find({
    eventId: event._id,
    type: { $ne: "test" },
    ...(status ? { status } : {}),
    ...(before ? { _id: { $lt: before } } : {}),
  }).sort({ _id: -1 }).limit(PAGE_SIZE + 1).lean();
  const page = rows.slice(0, PAGE_SIZE);
  const basePath = `/organizador/eventos/${id}/emails`;
  const filterLink = (value?: string) => value ? `${basePath}?estado=${value}` : basePath;

  return (
    <section className="mx-auto max-w-4xl space-y-5">
      <Link href={`/organizador/eventos/${id}`} className="text-sm underline underline-offset-4">Voltar ao evento</Link>
      <PageHeader eyebrow="Comunicação" title="Histórico de e-mails" description={`Envios do evento “${event.eventName}”. “Aceito pelo provedor” não confirma leitura nem entrega.`} />
      <nav aria-label="Filtrar por estado" className="flex flex-wrap gap-2 text-sm">
        {[["", "Todos"], ...Object.entries(statuses).map(([key, [label]]) => [key, label])].map(([key, label]) => (
          <Link key={key || "all"} href={filterLink(key || undefined)} aria-current={(status ?? "") === key ? "page" : undefined}
            className={`rounded-full border px-3 py-1.5 ${(status ?? "") === key ? "border-app-brand bg-app-brand-soft font-semibold" : "border-app-line"}`}>{label}</Link>
        ))}
      </nav>
      {page.length === 0 ? <p className="rounded-[1.25rem] border border-dashed border-app-line p-8 text-center text-sm text-app-ink-muted">Nenhum e-mail registrado.</p> : (
        <ul className="divide-y divide-app-line rounded-[1.5rem] border border-app-line bg-app-surface">
          {page.map((row) => {
            const [label, tone] = statuses[row.status as keyof typeof statuses] ?? [row.status, "warning" as const];
            return <li key={String(row._id)} className="space-y-1 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={tone}>{label}</Badge>
                <span className="font-medium">{types[row.type] ?? row.type}</span>
              </div>
              <p className="break-all text-sm text-app-ink-muted">{row.guestName || "Convidado"} · {row.email} · {formatDateTime((row.attemptedAt ?? row.createdAt).toISOString())}{row.attemptCount > 1 ? ` · ${row.attemptCount} tentativas` : ""}</p>
              {row.error && <p className="break-words text-sm">{row.error}</p>}
            </li>;
          })}
        </ul>
      )}
      {rows.length > PAGE_SIZE && (
        <Link className="text-sm underline" href={`${basePath}?${status ? `estado=${status}&` : ""}antes=${String(page[page.length - 1]._id)}`}>Mais antigos</Link>
      )}
    </section>
  );
}

export default function Page(props: Props) {
  return <Suspense fallback={<PageSpinner label="Carregando histórico" />}><History {...props} /></Suspense>;
}
