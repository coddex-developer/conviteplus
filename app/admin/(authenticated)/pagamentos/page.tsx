
import Link from "next/link";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { PaymentHistory } from "@/components/billing/payment-history";
import { BillingNav } from "@/components/dashboard/billing-nav";
import { BillingFormPanel, PaymentForm } from "@/components/dashboard/billing-forms";
import { hasValidAdminSession } from "@/lib/admin-auth";
import OrganizationDB from "@/models/OrganizationDB";
import { PageHeader } from "@/components/ui/page-header";
import { ReprocessPaymentForm } from "@/components/dashboard/reprocess-payment-form";

export default async function Page({ searchParams }: { searchParams: Promise<{ antes?: string; organizacao?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes, organizacao } = await searchParams;
  const organizationId = typeof organizacao === "string" && /^[a-f0-9]{24}$/i.test(organizacao) ? new Types.ObjectId(organizacao) : undefined;
  const href = organizationId ? `/admin/pagamentos?organizacao=${organizationId}` : "/admin/pagamentos";
  const before = typeof antes === "string" && /^[a-f0-9]{24}$/i.test(antes) ? antes : undefined;
  const rows = await OrganizationDB.find({}).select("name").sort({ name: 1 }).lean();
  const organizations = rows.map((row) => ({ id: String(row._id), name: row.name }));
  return <section className="premium-page space-y-5 p-4 sm:p-7">
    <PageHeader eyebrow="Cobrança" title="Pagamentos" description="Registre recebimentos e consulte o histórico da plataforma." />
    <BillingNav current="Pagamentos" />
    <BillingFormPanel title="Registrar pagamento recebido">
      <p className="mb-3 text-sm text-app-ink-muted">Use esta opção depois de confirmar o recebimento. Gerencie a renovação em Assinaturas.</p>
      <PaymentForm organizations={organizations} />
    </BillingFormPanel>
    <BillingFormPanel title="Consultar pagamento no Mercado Pago">
      <p className="mb-3 text-sm text-app-ink-muted">Consulta o provedor e aplica o resultado real pelo serviço de conciliação; não marca nenhum pedido como aprovado manualmente. A ação fica registrada na auditoria.</p>
      <ReprocessPaymentForm />
    </BillingFormPanel>
    <form action="/admin/pagamentos" className="flex flex-wrap items-end gap-3 rounded-app-lg border border-app-line bg-app-surface p-4">
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm">Filtrar por organização<select name="organizacao" defaultValue={organizationId?.toString() ?? ""} className="rounded-app-lg border border-app-line bg-app-canvas p-2"><option value="">Todas as organizações</option>{organizations.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
      <button className="rounded-app-lg bg-app-brand-soft px-4 py-2 font-semibold text-app-brand-ink" type="submit">Filtrar</button>
      <Link href="/admin/pagamentos" className="p-2 text-sm underline">Limpar</Link>
    </form>
    <PaymentHistory href={href} organizationId={organizationId} before={before} organizationNames={new Map(organizations.map((row) => [row.id, row.name]))} />
  </section>;
}
