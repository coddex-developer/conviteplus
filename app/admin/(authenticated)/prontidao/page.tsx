import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getSecurityReadiness } from "@/lib/security-readiness";
import { PageHeader } from "@/components/ui/page-header";
import { PageSpinner } from "@/components/ui/page-spinner";
import { AppPage } from "@/components/ui/app-surfaces";

async function Readiness() {
  if (!await hasValidAdminSession()) redirect("/admin/entrar");
  const data = await getSecurityReadiness();
  return <AppPage className="mx-auto max-w-4xl space-y-6 px-4 py-6">
    <PageHeader eyebrow="Plataforma" title="Prontidão para produção" description="Consulta de segurança e operação. Esta página não altera configurações nem libera pagamentos." />
    <section aria-labelledby="security-checks" className="rounded-xl border border-app-line bg-app-surface p-5">
      <h2 id="security-checks" className="text-xl font-semibold">Verificações da aplicação</h2>
      <ul className="mt-4 space-y-4">{data.checks.map(check => <li key={check.name}><strong>{check.ready ? "Confirmado" : "Requer configuração"} · {check.name}</strong><p className="text-sm text-app-ink-muted">{check.detail}</p></li>)}
        <li><strong>{data.mfaEnrolled ? "Confirmado" : "Requer cadastro"} · Segundo fator administrativo</strong><p className="text-sm text-app-ink-muted">A entrada administrativa exige senha e autenticador. Guarde os códigos de recuperação fora deste sistema.</p></li>
      </ul>
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-5" aria-labelledby="security-alerts">
      <h2 id="security-alerts" className="text-xl font-semibold">Atenção operacional</h2>
      <p className="mt-3" role={data.suspiciousGateCount ? "alert" : undefined}>{data.suspiciousGateCount ? `${data.suspiciousGateCount} combinação(ões) de evento e operador tiveram pelo menos dez recusas em quinze minutos. Confira a auditoria e as permissões da portaria.` : "Nenhum padrão de recusas repetidas identificado nos últimos quinze minutos."}</p>
      <p className="mt-3">Imagens aguardando descarte: {data.cleanupQueue}. O worker de notificações realiza novas tentativas automaticamente.</p>
      <Link className="mt-3 inline-block underline" href="/admin/logs">Consultar auditoria</Link>
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-5" aria-labelledby="security-logins">
      <h2 id="security-logins" className="text-xl font-semibold">Acessos e recuperação recentes</h2>
      {data.loginEvents.length ? <ul className="mt-3 space-y-2">{data.loginEvents.map((row, i) => <li key={i}>{row.action === "session.login" ? "Entrada administrativa" : row.action === "admin.mfa.enroll" ? "Autenticador cadastrado" : "Recuperação do autenticador"} · {row.createdAt.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</li>)}</ul> : <p className="mt-3">Nenhum registro nesta consulta.</p>}
    </section>
    <section className="rounded-xl border border-app-line bg-app-surface p-5">
      <h2 className="text-xl font-semibold">Conferência da infraestrutura</h2>
      <p className="mt-3 text-sm">Regras de firewall e IP, proteção das branches, recuperação de backup e credenciais dos provedores são administradas nos respectivos serviços. A aplicação não afirma que esses controles estão ativos. O roteiro de implantação inclui a conferência de cada um antes da liberação de produção.</p>
      <Link className="mt-3 inline-block underline" href="/admin/configuracoes">Abrir configurações</Link>
    </section>
  </AppPage>;
}
export default function Page() { return <Suspense fallback={<PageSpinner label="Conferindo prontidão" />}><Readiness /></Suspense>; }
