import { AppPage } from "@/components/ui/app-surfaces";
import { redirect } from "next/navigation";
import { AdminOAuthControl } from "@/components/dashboard/admin-oauth-control";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getAdminSettingsRecord, isGoogleOAuthEnabled } from "@/lib/admin-settings";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ teste?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const settings = await getAdminSettingsRecord();
  const [entries, query, enabled] = await Promise.all([
    OAuthRevisionDB.find().sort({ createdAt: -1 }).limit(30).lean(),
    searchParams,
    isGoogleOAuthEnabled(),
  ]);
  const legacy = settings?.googleClientId && settings.googleClientSecretEncrypted ? { clientId: settings.googleClientId, origin: settings.publicAppUrl || process.env.PUBLIC_APP_URL || "", selected: !settings.googleOAuthRevisionId } : null;
  const encryptionReady = Boolean(process.env.SETTINGS_ENCRYPTION_KEY && Buffer.byteLength(process.env.SETTINGS_ENCRYPTION_KEY) >= 32 && process.env.SETTINGS_ENCRYPTION_KEY !== process.env.JWT_SECRET);
  return <AppPage as="main" className="max-w-4xl space-y-5 p-4 sm:p-7"><PageHeader eyebrow="Integrações" title="Google OAuth" description="Gerencie as credenciais e a disponibilidade do login com Google." />
    {query.teste && <p role="status" className="rounded-app-md border border-app-line p-3 text-sm">{query.teste === "ok" ? "Teste concluído. A revisão já pode ser ativada." : "O teste falhou. Confira as credenciais e a URI de retorno."}</p>}
    <AdminOAuthControl enabled={enabled} origin={settings?.publicAppUrl || process.env.PUBLIC_APP_URL || "https://seu-dominio"} legacy={legacy} encryptionReady={encryptionReady}
      revisions={entries.map((row) => ({ id: String(row._id), clientId: row.clientId, origin: row.origin, tested: Boolean(row.testedAt), revoked: Boolean(row.revokedAt), selected: String(settings?.googleOAuthRevisionId) === String(row._id) }))} />
  </AppPage>;
}
