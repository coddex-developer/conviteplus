import { redirect } from "next/navigation";
import { AdminOAuthControl } from "@/components/dashboard/admin-oauth-control";
import { hasValidAdminSession } from "@/lib/admin-auth";
import { getAdminSettingsRecord } from "@/lib/admin-settings";
import OAuthRevisionDB from "@/models/OAuthRevisionDB";
import { PageHeader } from "@/components/ui/page-header";

export default async function Page({ searchParams }: { searchParams: Promise<{ teste?: string }> }) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const settings = await getAdminSettingsRecord();
  const [entries, query] = await Promise.all([OAuthRevisionDB.find().sort({ createdAt: -1 }).limit(30).lean(), searchParams]);
  const enabled = settings?.googleOAuthEnabled === true;
  return <main className="premium-page max-w-4xl space-y-5 p-6"><PageHeader eyebrow="Integrações" title="Google OAuth" description="Configure revisões de acesso com a conta Google." />
    {query.teste && <p role="status" className="rounded-app-md border border-app-line p-3 text-sm">{query.teste === "ok" ? "Teste concluído. A revisão já pode ser ativada." : "O teste falhou. Confira as credenciais e a URI de retorno."}</p>}
    <AdminOAuthControl enabled={enabled} origin={process.env.PUBLIC_APP_URL || settings?.publicAppUrl || "https://seu-dominio"}
      revisions={entries.map((row) => ({ id: String(row._id), clientId: row.clientId, origin: row.origin, tested: Boolean(row.testedAt), revoked: Boolean(row.revokedAt), active: enabled && String(settings?.googleOAuthRevisionId) === String(row._id) }))} />
  </main>;
}
