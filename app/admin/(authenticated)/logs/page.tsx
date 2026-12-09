import Link from "next/link";
import { AdminSearchFilters } from "@/components/dashboard/admin-search-filters";
import { AppPage } from "@/components/ui/app-surfaces";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { formatDateTime } from "@/lib/date-format";
import { EmptyState } from "@/components/ui/empty-state";
import AuditLogDB from "@/models/AuditLogDB";
import { PageHeader } from "@/components/ui/page-header";

const labels: Record<string, string> = {
  "event.create": "Evento criado",
  "event.update": "Evento editado",
  "event.settings_update": "Configurações de evento alteradas",
  "event.archive": "Evento arquivado",
  "event.restore": "Evento restaurado",
  "event.delete": "Evento excluído",
  "organizer.provision": "Organizador cadastrado",
  "organizer.update": "Perfil do organizador alterado",
  "organizer.suspend": "Organizador suspenso",
  "organizer.reactivate": "Organizador reativado",
  "organizer.delete": "Organizador excluído",
  "guest.create": "Convidado cadastrado",
  "guest.update": "Perfil do convidado alterado",
  "guest.suspend": "Convidado suspenso",
  "guest.reactivate": "Convidado reativado",
  "guest.delete": "Convidado excluído",
  "session.login": "Acesso autenticado",
  "session.revoke_all": "Sessões revogadas",
  "event.owner_migrate": "Evento atribuído à organização",
  "mercado_pago.test_mode_enable": "Modo de teste do Mercado Pago ativado",
  "mercado_pago.test_mode_disable": "Modo de produção do Mercado Pago ativado",
  "payment.record": "Pagamento manual registrado",
  "payment.reprocess": "Pagamento consultado no Mercado Pago",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ acao?: string; papel?: string; antes?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const query = await searchParams;
  const action = /^[a-z][a-z0-9_.]{1,79}$/.test(query.acao ?? "") ? query.acao : undefined;
  const role = query.papel === "admin" || query.papel === "organizer" ? query.papel : undefined;
  const before = /^[a-f0-9]{24}$/i.test(query.antes ?? "") ? query.antes : undefined;
  const params = new URLSearchParams({ ...(action ? { acao: action } : {}), ...(role ? { papel: role } : {}) });
  const href = "/admin/logs" + (params.size ? "?" + params : "");
  const rows = await AuditLogDB.find({ ...(action ? { action } : {}), ...(role ? { role } : {}), ...(before ? { _id: { $lt: before } } : {}) }).sort({ _id: -1 }).limit(101).maxTimeMS(5000).lean();
  const entries = rows.slice(0,100);
  return (
    <AppPage as="section" className="space-y-5 p-4 sm:p-7">
      <PageHeader eyebrow="Segurança" title="Auditoria" description="Consulte ações, responsáveis e motivos. Até 100 registros por página, do mais recente para o mais antigo." />
      <AdminSearchFilters action="/admin/logs" query="" search={false} filters={[
        { name: "acao", label: "Ação", value: action ?? "", options: Object.entries(labels).map(([value,label]) => ({value,label})) },
        { name: "papel", label: "Responsável", value: role ?? "", options: [{value:"admin",label:"Administrador"},{value:"organizer",label:"Organizador"}] },
      ]} />
      {entries.length === 0 ? <EmptyState title="Nenhuma ação registrada" /> : (
        <ul className="divide-y divide-app-line rounded-app-xl border border-app-line bg-app-surface">
          {entries.map((entry) => (
            <li className="space-y-1 p-4" key={String(entry._id)}>
              <p className="font-medium">{labels[entry.action] ?? entry.action}</p>
              <p className="text-sm text-app-ink-muted">{formatDateTime(entry.createdAt.toISOString())} · {entry.role === "admin" ? "Administrador" : "Organizador"}</p>
              <p className="break-all text-xs text-app-ink-muted">Responsável {String(entry.actorId)} · Registro {String(entry.resourceId)}</p>
              {entry.reason && <p className="break-words text-sm">Motivo: {entry.reason}</p>}
            </li>
          ))}
        </ul>
      )}
      <nav aria-label="Paginação da auditoria" className="flex flex-wrap justify-between gap-3 text-sm font-semibold text-app-brand-ink">{before && <Link className="inline-flex min-h-11 items-center underline" href={href}>Registros mais recentes</Link>}{rows.length > 100 && <Link className="inline-flex min-h-11 items-center underline" href={href + (params.size ? "&" : "?") + "antes=" + String(entries[entries.length - 1]._id)}>Registros anteriores</Link>}</nav>
    </AppPage>
  );
}
