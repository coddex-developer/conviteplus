import dbConnect from "@/lib/mongodb";
import { ticketMarketplaceMode } from "@/lib/ticketing/marketplace-mode";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import EventTicketOrderDB from "@/models/EventTicketOrderDB";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import SupportTicketDB from "@/models/SupportTicketDB";
import TicketMailDB from "@/models/TicketMailDB";
import type { AdminQueue } from "../admin-navigation";

const limit = 1000;
type Counter = { countDocuments: (filter: Record<string, unknown>) => { limit: (value: number) => { maxTimeMS: (value: number) => PromiseLike<number> } } };

/** Read-only triage: capped counts, bounded database time, no provider calls. */
export async function getAdminWorkQueue(): Promise<AdminQueue[]> {
  const mode = ticketMarketplaceMode();
  const definitions: (Omit<AdminQueue, "count" | "limited"> & { model: Counter; filter: Record<string, unknown>; available?: boolean })[] = [
    { id: "mediation", area: "financeiro", title: "Pagamentos em mediação", detail: "Cobranças reais aguardando revisão do provedor.", action: "Revisar pagamentos", href: "/admin/pagamentos?status=mediation#historico", environment: "production", model: CheckoutChargeDB, filter: { mode: "production", status: "in_mediation" } },
    { id: "orders", area: "financeiro", title: "Pedidos para conciliação", detail: "Pedidos cujo pagamento ainda exige conferência. Nenhum benefício será concedido nesta caixa.", action: "Consultar conciliação", href: "/admin/pagamentos?status=processing#historico", environment: "production", model: CheckoutOrderDB, filter: { mode: "production", paymentState: "reconciliation_required" } },
    { id: "refunds", area: "financeiro", title: "Reembolsos de ingressos solicitados", detail: "Revise o pedido e o estado financeiro antes de qualquer decisão.", action: "Consultar reembolsos", href: "/admin/ingressos?fila=reembolsos#pedidos", environment: mode ?? undefined, available: Boolean(mode), model: EventTicketOrderDB, filter: { mode, refundState: "requested" } },
    { id: "ticket-review", area: "financeiro", title: "Pedidos de ingressos em revisão", detail: "Divergências financeiras registradas para o ambiente indicado.", action: "Revisar pedidos", href: "/admin/ingressos?fila=revisao#pedidos", environment: mode ?? undefined, available: Boolean(mode), model: EventTicketOrderDB, filter: { mode, financialReview: true } },
    { id: "support", area: "atendimento", title: "Chamados abertos", detail: "Conversas aguardando resposta da administração.", action: "Abrir chamados", href: "/admin/suporte?situacao=open", model: SupportTicketDB, filter: { status: "open" } },
    { id: "uncertain", area: "comunicacao", title: "E-mails sem confirmação", detail: "Não reenviar automaticamente: confira o resultado para evitar duplicidade.", action: "Conferir envios", href: "/admin/automacoes?modo=production&estado=uncertain#historico", environment: "production", model: NotificationOutboxDB, filter: { mode: "production", status: "uncertain" } },
    { id: "failed", area: "comunicacao", title: "E-mails com falha", detail: "Consulte o motivo registrado e a ação de nova tentativa disponível no histórico.", action: "Revisar falhas", href: "/admin/automacoes?modo=production&estado=failed#historico", environment: "production", model: NotificationOutboxDB, filter: { mode: "production", status: "failed" } },
    { id: "scheduled", area: "comunicacao", title: "E-mails agendados", detail: "Aguardam o horário programado e a execução da fila; agendamento não indica falha.", action: "Consultar fila", href: "/admin/automacoes?modo=production&estado=scheduled#historico", environment: "production", model: NotificationOutboxDB, filter: { mode: "production", status: "scheduled" } },
    { id: "ticket-mail", area: "comunicacao", title: "Fila de e-mails de ingressos", detail: "Mensagens aguardando envio, em processamento ou sem confirmação pelo worker de ingressos.", action: "Ver operação de envios", href: "/admin/ingressos#operacao", model: TicketMailDB, filter: { status: { $in: ["queued", "processing", "uncertain"] } } },
  ];
  const connection = dbConnect();
  return Promise.all(definitions.map(async ({ model, filter, available = true, ...row }) => {
    if (!available) return { ...row, count: null, limited: false, detail: "Ambiente de ingressos não configurado. Consulte as configurações do módulo." };
    try {
      await connection;
      const count = await model.countDocuments(filter).limit(limit + 1).maxTimeMS(2500);
      return { ...row, count: Math.min(count, limit), limited: count > limit };
    } catch { return { ...row, count: null, limited: false }; }
  }));
}
