import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { formatBrl } from "@/lib/billing-display";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";

type Props = {
  now: Date;
  payments: number | null;
  tickets: number | null;
  emails: number | null;
  summary: { gross: number; refunds: number; count: number; unverified: number } | null;
};

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "full", timeZone: DEFAULT_TIME_ZONE });
const panel = "min-w-0 rounded-app-2xl border border-app-line bg-app-surface p-5 sm:p-6";

export function AdminOverview({ now, payments, tickets, emails, summary }: Props) {
  const queues = [
    { count: payments, name: "Pagamentos", one: "pagamento em revisão", many: "pagamentos em revisão", detail: "Confira as cobranças em mediação no Mercado Pago.", action: "Revisar pagamentos", href: "/admin/pagamentos?status=mediation#historico" },
    { count: tickets, name: "Suporte", one: "chamado aberto", many: "chamados abertos", detail: "Aguardando resposta do suporte.", action: "Abrir chamados", href: "/admin/suporte?situacao=open" },
    { count: emails, name: "E-mails", one: "envio de e-mail sem confirmação", many: "envios de e-mail sem confirmação", detail: "Confira o histórico de envio das automações.", action: "Verificar envios", href: "/admin/automacoes?modo=production&estado=uncertain#historico" },
  ];
  const pending = queues.filter(queue => queue.count !== null && queue.count > 0);
  const [priority, ...others] = pending;
  const unavailable = queues.filter(queue => queue.count === null);
  const title = (queue: typeof queues[number]) => `${queue.count?.toLocaleString("pt-BR")} ${queue.count === 1 ? queue.one : queue.many}`;

  return (
    <main className="mx-auto w-full max-w-6xl space-y-5 p-4 text-app-ink sm:p-7">
      <header>
        <p className="mb-2 text-sm text-app-ink-muted">{date.format(now)}</p>
        <h1 className="font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Visão geral</h1>
        <Link href="/admin/pendencias" className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold text-app-brand-ink underline">Consultar todas as pendências<ChevronRight aria-hidden="true" size={16} /></Link>
      </header>
      {priority ? (
        <section aria-labelledby="prioridade" className="flex flex-col items-start justify-between gap-5 rounded-app-2xl bg-app-brand p-5 text-app-brand-fg sm:p-7 lg:flex-row lg:items-center">
          <div><p className="text-sm">Prioridade de hoje</p>
            <h2 id="prioridade" className="my-2 font-heading text-2xl font-semibold sm:text-3xl">{title(priority)}</h2>
            <p>{priority.detail}</p>
          </div>
          <Link className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-app-lg bg-app-surface px-4 font-semibold text-app-brand-ink" href={priority.href}>{priority.action}<ChevronRight aria-hidden="true" size={16} /></Link>
        </section>
      ) : unavailable.length === 0 && <section className={panel}><h2 className="font-heading text-xl font-semibold">Tudo em dia</h2><p className="mt-1 text-app-ink-muted">Nenhuma mediação, chamado aberto ou envio incerto nestes indicadores. Consulte a caixa de pendências para pedidos, reembolsos e demais filas.</p></section>}
      {unavailable.length > 0 && <p role="status" className={panel}>Consulta indisponível: {unavailable.map(queue => queue.name).join(", ")}. <a href="/admin" className="font-semibold text-app-brand-ink underline">Tentar novamente</a></p>}
      <div className="grid items-start gap-4 lg:grid-cols-[3fr_2fr]">
        {others.length > 0 && <section className={panel}>
          <h2 className="font-heading text-xl font-semibold">Outras pendências</h2>
          <ul className="mt-2 divide-y divide-app-line">
            {others.map(queue => <li key={queue.href}><Link href={queue.href} className="flex min-h-11 items-center justify-between gap-3 py-4 hover:text-app-brand-ink">
              <span><strong className="block">{title(queue)}</strong><span className="text-sm text-app-ink-muted">{queue.detail}</span></span><ChevronRight aria-hidden="true" size={18} />
            </Link></li>)}
          </ul>
        </section>}
        <section className={panel}>
          <h2 className="font-heading text-xl font-semibold">Resumo do mês</h2>
          {summary ? <dl className="my-4 space-y-3">
            <div className="flex flex-col-reverse"><dt className="text-sm text-app-ink-muted">Receita após estornos</dt><dd className="font-heading text-3xl font-semibold tabular-nums">{summary.unverified ? "Em conciliação" : formatBrl(summary.gross - summary.refunds)}</dd></div>
            <div className="flex justify-between border-t border-app-line pt-3"><dt>Vendas</dt><dd className="font-semibold tabular-nums">{summary.count.toLocaleString("pt-BR")}</dd></div>
          </dl> : <p className="my-4 text-app-ink-muted">Resumo financeiro indisponível. <a href="/admin" className="underline">Tentar novamente</a></p>}
          <Link href="/admin/pagamentos/relatorio" className="inline-flex min-h-11 items-center gap-1 font-semibold text-app-brand-ink">Abrir financeiro<ChevronRight aria-hidden="true" size={16} /></Link>
        </section>
      </div>
    </main>
  );
}
