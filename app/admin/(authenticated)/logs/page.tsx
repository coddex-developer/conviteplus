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

export default async function Page() {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const entries = await AuditLogDB.find().sort({ createdAt: -1, _id: -1 }).limit(100).lean();
  return (
    <AppPage as="section" className="space-y-5 p-4 sm:p-7">
      <PageHeader eyebrow="Segurança" title="Auditoria" description="Até 100 ações recentes realizadas na plataforma." />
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
    </AppPage>
  );
}
