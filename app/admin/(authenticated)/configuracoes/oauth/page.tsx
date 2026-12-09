import { AppPage } from "@/components/ui/app-surfaces";
import { redirect } from "next/navigation";
import { AdminOAuthControl } from "@/components/dashboard/admin-oauth-control";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getAdminSettingsRecord, getGoogleOAuthSettings } from "@/lib/admin-settings";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ teste?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const settings = await getAdminSettingsRecord();
  const [entries, query, oauth] = await Promise.all([
    OAuthRevisionDB.find().sort({ createdAt: -1 }).limit(30).lean(),
    searchParams,
    getGoogleOAuthSettings().then(value => ({ enabled: value.enabled, origin: value.publicAppUrl, revision: value.revision, readable: true })).catch(() => ({ enabled: false, origin: "", revision: "", readable: false })),
  ]);
  const enabled = oauth.enabled;
  const legacy = settings?.googleClientId && settings.googleClientSecretEncrypted ? { clientId: settings.googleClientId, origin: settings.publicAppUrl || process.env.PUBLIC_APP_URL || "", selected: !settings.googleOAuthRevisionId } : null;
  const encryptionReady = Boolean(process.env.SETTINGS_ENCRYPTION_KEY && Buffer.byteLength(process.env.SETTINGS_ENCRYPTION_KEY) >= 32 && process.env.SETTINGS_ENCRYPTION_KEY !== process.env.JWT_SECRET);
  return <AppPage as="main" className="max-w-4xl space-y-5 p-4 sm:p-7"><PageHeader eyebrow="Integrações" title="Google OAuth" description="Gerencie as credenciais e a disponibilidade do login com Google." />
    {query.teste && <p role="status" className="rounded-app-md border border-app-line p-3 text-sm">{query.teste === "ok" ? "Teste concluído. A revisão já pode ser ativada." : "O teste falhou. Confira as credenciais e a URI de retorno."}</p>}
    <section className="space-y-2 rounded-app-xl border border-app-line bg-app-surface p-4" aria-labelledby="oauth-health-title">
      <h2 id="oauth-health-title" className="font-heading font-semibold">Diagnóstico da configuração</h2>
      <dl className="grid gap-2 text-sm">
        <div><dt className="font-medium">Chave de criptografia</dt><dd>{encryptionReady ? "Configurada (formato válido)." : "Ausente, curta ou igual à chave de sessão."}</dd></div>
        <div><dt className="font-medium">Credenciais selecionadas</dt><dd>{!oauth.readable ? "Não foi possível ler as credenciais salvas. Confira as chaves originais de criptografia; não as substitua sem migração." : enabled ? "Disponíveis. Ainda é necessário validar a conexão com o Google." : "Acesso desativado, credenciais incompletas, revisão não testada ou funcionalidade desabilitada."}</dd></div>
        <div><dt className="font-medium">Origem efetiva</dt><dd className="break-all">{oauth.origin || "Indisponível"}</dd></div>
        <div><dt className="font-medium">Origem JavaScript e URI de retorno</dt><dd className="break-all">{oauth.origin || "Configure uma origem HTTPS"}</dd>{oauth.origin && <dd className="break-all">{oauth.origin.replace(/\/+$/, "")}/api/guest/auth/google/callback</dd>}</div>
        <div><dt className="font-medium">Ambiente</dt><dd>{process.env.VERCEL_ENV ?? "Local"}</dd></div>
      </dl>
      <p className="text-xs text-app-ink-muted">As configurações armazenadas no painel têm prioridade sobre as variáveis de ambiente. Este diagnóstico não exibe segredos nem valida a autorização externa do Google.</p>
    </section>
    <AdminOAuthControl enabled={enabled} origin={settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "https://seu-dominio"} legacy={legacy} encryptionReady={encryptionReady}
      revisions={entries.map((row) => ({ id: String(row._id), clientId: row.clientId, origin: row.origin, tested: Boolean(row.testedAt), revoked: Boolean(row.revokedAt), selected: String(settings?.googleOAuthRevisionId) === String(row._id) }))} />
  </AppPage>;
}
