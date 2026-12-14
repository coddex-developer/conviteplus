import { formatBrl } from "@/lib/billing-display";
import type { Types } from "mongoose";
import { DEFAULT_TIME_ZONE } from "@/lib/timezone";
import type { EmailContent } from "@/lib/notifications/layout";
import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import EventDB from "@/models/EventDB";
import OrganizationDB from "@/models/OrganizationDB";
import SubscriptionDB from "@/models/SubscriptionDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import UserDB from "@/models/UserDB";

export type NotificationCategory = "transactional" | "security" | "event" | "commercial";

export type OutboxEntry = {
  type: string;
  recipientUserId: Types.ObjectId;
  organizationId?: Types.ObjectId | null;
  eventId?: Types.ObjectId | null;
  orderId?: Types.ObjectId | null;
  payload?: Record<string, unknown> | null;
  scheduledAt: Date;
  providerPaymentId?: string | null;
  mode: "test" | "production";
};

export type SendDecision =
  | { action: "send" }
  | { action: "cancel"; reason: string }
  | { action: "defer"; reason: string; minutes: number };

export type NotificationDefinition = {
  label: string;
  category: NotificationCategory;
  audience: string;
  trigger: string;
  /** Envio imediato pelos gatilhos ou agendado pelo funil, com atraso padrão em minutos. */
  defaultDelayMinutes: number;
  defaultEnabled: boolean;
  /** Mensagens essenciais não podem ser desativadas no painel. */
  essential: boolean;
  render: (payload: Record<string, unknown>) => EmailContent;
  revalidate?: (entry: OutboxEntry) => Promise<SendDecision>;
};

const SEND: SendDecision = { action: "send" };
const dateFormat = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: DEFAULT_TIME_ZONE });

const text = (value: unknown, fallback = "") => typeof value === "string" ? value : fallback;
const cents = (value: unknown) => typeof value === "number" && Number.isFinite(value) ? value : 0;
const when = (value: unknown) => {
  const date = typeof value === "string" || value instanceof Date ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? dateFormat.format(date) : "";
};

async function organizationIds(userId: Types.ObjectId) {
  const rows = await OrganizationMemberDB.find({ userId, active: true }).select("organizationId").lean<Array<{organizationId:Types.ObjectId}>>();
  return rows.map((row) => row.organizationId);
}

async function activeRecipient(entry: OutboxEntry): Promise<SendDecision> {
  const user = await UserDB.exists({ _id: entry.recipientUserId, role: "organizer", active: true });
  if (!user) return { action: "cancel", reason: "Conta inativa ou excluída" };
  if (entry.organizationId && !(await OrganizationDB.exists({ _id: entry.organizationId, active: true }))) return { action: "cancel", reason: "Organização indisponível" };
  if (entry.organizationId && !(await OrganizationMemberDB.exists({ organizationId: entry.organizationId, userId: entry.recipientUserId, active: true }))) return { action: "cancel", reason: "Vínculo com a organização encerrado" };
  return SEND;
}

async function hasActiveCheckout(organizationId: Types.ObjectId | null | undefined) {
  return Boolean(await CheckoutOrderDB.exists({
    organizationId, mode:"production",
    paymentState: { $in: ["awaiting_payment", "checkout_created", "processing", "reconciliation_required"] },
    createdAt: { $gte: new Date(Date.now() - 2 * 86_400_000) },
  }));
}

async function approvedChargeSince(organizationId: Types.ObjectId | null | undefined, since: Date, mode: OutboxEntry["mode"]) {
  return Boolean(await CheckoutChargeDB.exists({ organizationId, mode, status: "approved", paidAt: { $gte: since } }));
}

/** Rascunho: precisa continuar existindo, sem publicação e sem atividade desde o agendamento. */
async function draftStillIdle(entry: OutboxEntry): Promise<SendDecision> {
  const base = await activeRecipient(entry);
  if (base.action !== "send") return base;
  const event = await EventDB.findOne({ _id: entry.eventId, organizationId: entry.organizationId, archivedAt: null })
    .select("published billingGrant updatedAt").lean();
  if (!event) return { action: "cancel", reason: "Evento removido ou arquivado" };
  if (event.published !== false || event.billingGrant) return { action: "cancel", reason: "Convite já publicado" };
  const editedAt = text(entry.payload?.eventUpdatedAt);
  if (editedAt && event.updatedAt && event.updatedAt.getTime() > new Date(editedAt).getTime()) {
    return { action: "cancel", reason: "O rascunho foi editado novamente" };
  }
  if (await hasActiveCheckout(entry.organizationId)) return { action: "cancel", reason: "Compra em andamento" };
  return SEND;
}

export const NOTIFICATION_CATALOG: Record<string, NotificationDefinition> = {
  organizer_welcome: {
    label: "Boas-vindas do organizador", category: "transactional", audience: "Organizador",
    trigger: "Primeiro cadastro concluído (código por e-mail ou Google)", defaultDelayMinutes: 0, defaultEnabled: true, essential: false,
    render: () => ({
      subject: "Bem-vindo ao ConvitePlus", heading: "Sua conta está pronta",
      paragraphs: ["Criar, editar e visualizar convites é gratuito. Você só paga quando decidir publicar."],
      ctaLabel: "Criar meu convite", ctaPath: "/organizador/eventos/novo",
    }),
    revalidate: activeRecipient,
  },
  first_invitation_created: {
    label: "Primeiro convite criado", category: "transactional", audience: "Organizador",
    trigger: "Primeiro convite salvo pela organização (uma vez)", defaultDelayMinutes: 0, defaultEnabled: true, essential: false,
    render: (p) => ({
      subject: "Seu primeiro convite foi salvo", heading: "Primeiro convite salvo",
      paragraphs: [`“${text(p.eventName, "Seu convite")}” está salvo como rascunho. Continue editando quando quiser; publicar é uma ação separada.`],
      ctaLabel: "Abrir convite", ctaPath: `/organizador/eventos/${text(p.eventId)}`,
    }),
    revalidate: activeRecipient,
  },
  invitation_published: {
    label: "Convite publicado", category: "event", audience: "Organizador",
    trigger: "Publicação efetivamente ativa", defaultDelayMinutes: 0, defaultEnabled: true, essential: false,
    render: (p) => ({
      subject: "Seu convite está no ar", heading: "Convite publicado",
      paragraphs: [`“${text(p.eventName, "Seu convite")}” já pode receber respostas. Copie o link de compartilhamento na página do evento.`],
      ctaLabel: "Gerenciar evento", ctaPath: `/organizador/eventos/${text(p.eventId)}`,
    }),
    revalidate: async entry => {
      const base=await activeRecipient(entry);if(base.action!=="send")return base;
      return await EventDB.exists({_id:entry.eventId,organizationId:entry.organizationId,published:true,archivedAt:null})?SEND:{action:"cancel",reason:"Convite não está mais publicado"};
    },
  },
  invitation_unpublished: {
    label: "Convite despublicado", category: "event", audience: "Organizador",
    trigger: "Despublicação voluntária concluída", defaultDelayMinutes: 0, defaultEnabled: true, essential: false,
    render: (p) => ({
      subject: "Seu convite foi despublicado", heading: "Convite despublicado",
      paragraphs: [`O link de “${text(p.eventName, "seu convite")}” está indisponível e os convidados não podem responder por enquanto. Respostas e presentes foram preservados. Créditos já utilizados não são devolvidos; para publicar novamente, será necessário um novo consumo avulso ou uma vaga disponível na assinatura.`],
      ctaLabel: "Abrir evento", ctaPath: `/organizador/eventos/${text(p.eventId)}`,
    }),
    revalidate: async entry => {
      const base=await activeRecipient(entry);if(base.action!=="send")return base;
      return await EventDB.exists({_id:entry.eventId,organizationId:entry.organizationId,published:false,archivedAt:null})?SEND:{action:"cancel",reason:"Estado do convite mudou"};
    },
  },
  auto_publication_failed: {
    label: "Publicação automática não concluída", category: "transactional", audience: "Organizador",
    trigger: "Pagamento aprovado e publicação automática falhou", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Pagamento confirmado: falta publicar seu convite", heading: "Pagamento confirmado, convite ainda não publicado",
      paragraphs: [`Recebemos o pagamento de “${text(p.planName, "sua compra")}”, mas não conseguimos publicar “${text(p.eventName, "o convite")}” automaticamente. O benefício está preservado e você não precisa pagar novamente.`],
      ctaLabel: "Publicar agora", ctaPath: `/organizador/eventos/${text(p.eventId)}`,
    }),
  },
  payment_rejected: {
    label: "Pagamento recusado", category: "transactional", audience: "Comprador",
    trigger: "Recusa confirmada pelo provedor", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Pagamento não aprovado — ConvitePlus", heading: "Seu pagamento não foi aprovado",
      paragraphs: [`O pagamento de ${formatBrl(cents(p.amountCents))} de “${text(p.planName, "sua compra")}” não foi aprovado. Confira a situação da compra antes de tentar um novo pagamento.`],
      ctaLabel: "Consultar ofertas", ctaPath: "/organizador/assinatura/ofertas",
    }),
  },
  payment_processing_delayed: {
    label: "Pagamento em processamento", category: "transactional", audience: "Comprador",
    trigger: "Pagamento ainda em processamento após o intervalo configurado", defaultDelayMinutes: 30, defaultEnabled: true, essential: false,
    render: (p) => ({
      subject: "Seu pagamento ainda está em processamento", heading: "Estamos aguardando a confirmação",
      paragraphs: [`O pagamento de “${text(p.planName, "sua compra")}” ainda está em processamento no provedor. Não é preciso pagar novamente: avisaremos assim que for confirmado.`],
      ctaLabel: "Acompanhar pagamento", ctaPath: "/organizador/assinatura/pagamentos",
    }),
    revalidate: async (entry) => {
      const order = await CheckoutOrderDB.findOne({ _id: entry.orderId, organizationId: entry.organizationId }).select("paymentState lastReconciliationAt mode").lean();
      return order?.paymentState === "processing" && order.mode === entry.mode ? SEND : { action: "cancel", reason: "O pagamento já foi resolvido" };
    },
  },
  payment_refunded: {
    label: "Pagamento estornado", category: "transactional", audience: "Comprador",
    trigger: "Estorno total confirmado", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Pagamento estornado — ConvitePlus", heading: "Pagamento estornado",
      paragraphs: [`O pagamento de “${text(p.planName, "sua compra")}” (${formatBrl(cents(p.amountCents))}) foi estornado. Os benefícios vinculados a essa cobrança foram encerrados; compras independentes não são afetadas.`],
      ctaLabel: "Ver histórico", ctaPath: "/organizador/assinatura/pagamentos",
    }),
  },
  payment_partially_refunded: {
    label: "Estorno parcial", category: "transactional", audience: "Comprador",
    trigger: "Estorno parcial confirmado", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Estorno parcial — ConvitePlus", heading: "Estorno parcial registrado",
      paragraphs: [`Foram devolvidos ${formatBrl(cents(p.refundedAmountCents))} do pagamento de “${text(p.planName, "sua compra")}”. Confira o histórico e os benefícios atuais na sua conta.`],
      ctaLabel: "Ver histórico", ctaPath: "/organizador/assinatura/pagamentos",
    }),
  },
  payment_disputed: {
    label: "Pagamento em contestação", category: "transactional", audience: "Comprador",
    trigger: "Contestação ou mediação confirmada", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Pagamento em contestação — ConvitePlus", heading: "Seu pagamento está em contestação",
      paragraphs: [`O pagamento de “${text(p.planName, "sua compra")}” foi contestado junto ao provedor. Os benefícios vinculados podem ser suspensos até a conclusão. Em caso de dúvida, fale com o suporte.`],
      ctaLabel: "Falar com o suporte", ctaPath: "/organizador/ajuda",
    }),
  },
  subscription_cancelled: {
    label: "Assinatura cancelada", category: "transactional", audience: "Organizador",
    trigger: "Cancelamento efetivo ou programado confirmado", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Assinatura cancelada — ConvitePlus", heading: p.scheduled ? "Cancelamento programado" : "Assinatura cancelada",
      paragraphs: [p.scheduled
        ? `Sua assinatura “${text(p.planName)}” não será renovada. Os benefícios continuam até ${when(p.expiresAt) || "o fim do período já pago"}.`
        : `Sua assinatura “${text(p.planName)}” foi encerrada.`],
      ctaLabel: "Ver assinatura", ctaPath: "/organizador/assinatura",
    }),
    revalidate: async entry => {
      const expiresAt=new Date(text(entry.payload?.expiresAt));
      if(!Number.isFinite(expiresAt.getTime()))return {action:"cancel",reason:"Vigência não identificada"};
      return await SubscriptionDB.exists({organizationId:entry.organizationId,expiresAt,status:{$in:["cancellation_scheduled","cancelled","expired"]}})?SEND:{action:"cancel",reason:"Estado da assinatura mudou"};
    },
  },
  subscription_expired: {
    label: "Assinatura encerrada", category: "transactional", audience: "Organizador",
    trigger: "Cobertura da assinatura realmente encerrada", defaultDelayMinutes: 0, defaultEnabled: true, essential: true,
    render: (p) => ({
      subject: "Sua assinatura terminou — ConvitePlus", heading: "Assinatura encerrada",
      paragraphs: [`A cobertura da assinatura “${text(p.planName)}” terminou. Convites cobertos por ela podem ter sido despublicados; edições continuam gratuitas.`],
      ctaLabel: "Ver opções", ctaPath: "/organizador/assinatura/ofertas",
    }),
    revalidate: async entry => {
      const expiresAt=new Date(text(entry.payload?.expiresAt));
      if(!Number.isFinite(expiresAt.getTime()))return {action:"cancel",reason:"Vigência não identificada"};
      return await SubscriptionDB.exists({organizationId:entry.organizationId,expiresAt,status:"expired"})?SEND:{action:"cancel",reason:"Assinatura renovada ou alterada"};
    },
  },
  invitation_expiring: {
    label: "Convite perto de vencer", category: "event", audience: "Organizador",
    trigger: "Publicação avulsa a 7, 3 ou 1 dia do vencimento", defaultDelayMinutes: 0, defaultEnabled: true, essential: false,
    render: p => ({
      subject: "Seu convite vence em breve", heading: "Validade do convite",
      paragraphs: [`O convite “${text(p.eventName,"Seu convite")}” estará disponível até ${when(p.expiresAt)}. Confira a validade no gerenciamento do evento.`],
      ctaLabel: "Gerenciar convite", ctaPath: `/organizador/eventos/${text(p.eventId)}`,
    }),
    revalidate: async entry => {
      const base=await activeRecipient(entry);if(base.action!=="send")return base;
      const expiresAt=new Date(text(entry.payload?.expiresAt));
      if(!(expiresAt.getTime()>Date.now()))return {action:"cancel",reason:"A publicação já venceu"};
      return await EventDB.exists({_id:entry.eventId,organizationId:entry.organizationId,archivedAt:null,published:true,"billingGrant.kind":"package","billingGrant.status":"active","billingGrant.validUntil":expiresAt})?SEND:{action:"cancel",reason:"A publicação mudou"};
    },
  },
  subscription_expiring: {
    label: "Assinatura perto de vencer", category: "event", audience: "Organizador",
    trigger: "Cobertura mensal real próxima do vencimento", defaultDelayMinutes: 3 * 24 * 60, defaultEnabled: true, essential: false,
    render: p => ({
      subject: "Sua assinatura vence em breve", heading: "Vencimento da assinatura",
      paragraphs: [`A cobertura de “${text(p.planName)}” está prevista até ${when(p.expiresAt)}. Confira o estado e a renovação na sua conta. Créditos avulsos eventualmente adquiridos não perdem a validade.`],
      ctaLabel: "Ver assinatura", ctaPath: "/organizador/assinatura",
    }),
    revalidate: async entry => {
      const active = await activeRecipient(entry);
      if (active.action !== "send") return active;
      const expiresAt = new Date(text(entry.payload?.expiresAt));
      const row = await SubscriptionDB.exists({ organizationId: entry.organizationId, expiresAt, revokedAt:null, status: { $in: ["active","cancellation_scheduled"] } });
      return row && expiresAt.getTime() > Date.now() ? SEND : {action:"cancel",reason:"A cobertura mudou ou já venceu"};
    },
  },
  signup_no_invite: {
    label: "Cadastro sem convite", category: "commercial", audience: "Organizador",
    trigger: "Conta ativa sem nenhum convite criado", defaultDelayMinutes: 24 * 60, defaultEnabled: false, essential: false,
    render: () => ({
      subject: "Que tal criar seu primeiro convite?", heading: "Seu convite está a poucos passos",
      paragraphs: ["Escolha um modelo, personalize e visualize gratuitamente. Você só paga ao publicar."],
      ctaLabel: "Criar primeiro convite", ctaPath: "/organizador/eventos/novo",
    }),
    revalidate: async (entry) => {
      const base = await activeRecipient(entry);
      if (base.action !== "send") return base;
      const orgs = await organizationIds(entry.recipientUserId);
      return await EventDB.exists({ organizationId: { $in: orgs } })
        ? { action: "cancel", reason: "Convite já criado" } : SEND;
    },
  },
  draft_abandoned: {
    label: "Criação abandonada", category: "commercial", audience: "Organizador",
    trigger: "Rascunho incompleto sem atividade", defaultDelayMinutes: 120, defaultEnabled: false, essential: false,
    render: (p) => ({
      subject: "Continue de onde parou", heading: "Seu convite ainda está esperando",
      paragraphs: [`“${text(p.eventName, "Seu rascunho")}” está salvo, mas faltam informações. Retome a edição exatamente de onde parou.`],
      ctaLabel: "Continuar criação", ctaPath: `/organizador/eventos/${text(p.eventId)}/editar`,
    }),
    revalidate: draftStillIdle,
  },
  ready_not_published: {
    label: "Convite pronto, não publicado", category: "commercial", audience: "Organizador",
    trigger: "Rascunho completo sem publicação nem compra em andamento", defaultDelayMinutes: 24 * 60, defaultEnabled: false, essential: false,
    render: (p) => ({
      subject: "Seu convite está pronto para publicar", heading: "Falta só publicar",
      paragraphs: [`“${text(p.eventName, "Seu convite")}” está completo. Revise e publique para compartilhar o link com seus convidados.`],
      ctaLabel: "Revisar e publicar", ctaPath: `/organizador/eventos/${text(p.eventId)}`,
    }),
    revalidate: draftStillIdle,
  },
  checkout_abandoned: {
    label: "Checkout abandonado", category: "commercial", audience: "Comprador",
    trigger: "Pedido iniciado e ainda sem confirmação registrada", defaultDelayMinutes: 30, defaultEnabled: false, essential: false,
    render: (p) => ({
      subject: "Sua compra ainda não foi concluída", heading: "Acompanhe sua compra",
      paragraphs: [`Você iniciou a compra de “${text(p.planName, "um plano")}”. Se já pagou, ela será reconhecida automaticamente; confira o estado antes de pagar novamente.`],
      ctaLabel: "Acompanhar compra", ctaPath: "/organizador/assinatura/pagamentos",
    }),
    revalidate: async (entry) => {
      const base = await activeRecipient(entry);
      if (base.action !== "send") return base;
      const order = await CheckoutOrderDB.findOne({ _id: entry.orderId, organizationId: entry.organizationId }).select("paymentState lastReconciliationAt mode").lean();
      if (!order || order.mode !== entry.mode) return { action: "cancel", reason: "Pedido não encontrado" };
      if (!order.lastReconciliationAt || Date.now()-order.lastReconciliationAt.getTime()>26*3600000) return {action:"defer",minutes:120,reason:"Aguardando nova conciliação"};
      if (order.paymentState === "processing") return { action: "cancel", reason: "Pagamento em processamento" };
      if (!["awaiting_payment", "checkout_created"].includes(order.paymentState)) return { action: "cancel", reason: "O pedido já foi resolvido" };
      return await approvedChargeSince(entry.organizationId, entry.scheduledAt, entry.mode)
        ? { action: "cancel", reason: "Compra concluída" } : SEND;
    },
  },
};

export const FUNNEL_TYPES = ["signup_no_invite", "draft_abandoned", "ready_not_published", "checkout_abandoned"] as const;
