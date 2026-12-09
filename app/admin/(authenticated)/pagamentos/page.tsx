import { AppPage } from "@/components/ui/app-surfaces";
import Link from "next/link";

import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { PaymentHistory } from "@/components/billing/payment-history";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { BillingFormPanel, PaymentForm } from "@/components/dashboard/billing-forms";
import { hasValidAdminSession } from "@/lib/admin-auth";
import OrganizationDB from "@/models/OrganizationDB";
import { PageHeader } from "@/components/ui/page-header";
import { ReprocessPaymentForm } from "@/components/dashboard/reprocess-payment-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string; organizacao?: string; busca?: string; modalidade?: string; status?: string; metodo?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes, organizacao, busca, modalidade, status, metodo } = await searchParams;
  const organizationId = typeof organizacao === "string" && /^[a-f0-9]{24}$/i.test(organizacao) ? new Types.ObjectId(organizacao) : undefined;
  const query = typeof busca === "string" ? busca.trim().slice(0,100) : "";
  const kinds = [{value:"monthly",label:"Mensal"},{value:"package",label:"Avulso"},{value:"manual",label:"Registro manual"}];
  const statuses = [{value:"mediation",label:"Em mediação (produção)"},{value:"approved",label:"Pago"},{value:"pending",label:"Aguardando pagamento"},{value:"processing",label:"Em processamento"},{value:"rejected",label:"Recusado"},{value:"canceled",label:"Cancelado ou expirado"},{value:"refunded",label:"Estornado"},{value:"partial",label:"Estorno parcial"},{value:"disputed",label:"Em contestação"}];
  const methods = [{value:"pix",label:"Pix"},{value:"boleto",label:"Boleto"},{value:"card",label:"Cartão"},{value:"balance",label:"Saldo Mercado Pago"},{value:"unknown",label:"Não informado"}];
  const kind = kinds.some(option=>option.value===modalidade) ? modalidade! : "";
  const selectedStatus = statuses.some(option=>option.value===status) ? status! : "";
  const method = methods.some(option=>option.value===metodo) ? metodo! : "";
  const params = new URLSearchParams({ ...(organizationId ? {organizacao:String(organizationId)} : {}), ...(query ? {busca:query} : {}), ...(kind ? {modalidade:kind} : {}), ...(selectedStatus ? {status:selectedStatus} : {}), ...(method ? {metodo:method} : {}) });
  const href = "/admin/pagamentos" + (params.size ? "?" + params.toString() : "");
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const rows = await OrganizationDB.find({}).select("name").sort({ name: 1 }).lean();
  const organizations = rows.map((row) => ({ id: String(row._id), name: row.name }));
  return <AppPage as="section" className="space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Cobrança" title="Pagamentos" description="Registre recebimentos e consulte o histórico da plataforma." />
    <Link className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline" href="/admin/pagamentos/relatorio">Consultar relatório financeiro</Link>
    <BillingNav current="Pagamentos" />
    <BillingFormPanel title="Registrar pagamento recebido">
      <p className="mb-3 text-sm text-app-ink-muted">Use esta opção depois de confirmar o recebimento. Gerencie a renovação em Assinaturas.</p>
      <PaymentForm organizations={organizations} />
    </BillingFormPanel>
    <section id="conciliacao" className="scroll-mt-24"><BillingFormPanel title="Consultar pagamento no Mercado Pago">
      <p className="mb-3 text-sm text-app-ink-muted">Consulta o provedor e aplica o resultado real pelo serviço de conciliação; não marca nenhum pedido como aprovado manualmente. A ação fica registrada na auditoria.</p>
      <ReprocessPaymentForm />
    </BillingFormPanel></section>
    <div className="rounded-app-lg border border-app-line bg-app-surface"><AdminSearchFilters key={href} action="/admin/pagamentos" query={query} placeholder="Organização ou referência" filters={[
      {name:"organizacao",label:"Organização",value:organizationId?.toString() ?? "",options:organizations.map(row=>({value:row.id,label:row.name}))},
      {name:"modalidade",label:"Modalidade",value:kind,options:kinds},
      {name:"status",label:"Status",value:selectedStatus,options:statuses},
      {name:"metodo",label:"Forma de pagamento",value:method,options:methods},
    ]} /></div>
    <PaymentHistory adminFilters={{query,kind,status:selectedStatus,method}} href={href} organizationId={organizationId} before={before} organizationNames={new Map(organizations.map((row) => [row.id, row.name]))} />
  </AppPage>;
}
