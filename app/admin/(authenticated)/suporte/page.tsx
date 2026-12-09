import { redirect } from "next/navigation";
import Link from "next/link";
import { SupportCenter } from "@/components/support/support-center";
import { hasValidAdminSession } from "@/lib/admin-auth";

export default async function Page({ searchParams }: {
  searchParams: Promise<{ antes?: string; situacao?: string; chamado?: string }>;
}) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes, situacao, chamado } = await searchParams;
  const status = situacao === "open" || situacao === "answered" || situacao === "resolved" ? situacao : undefined;
  return <><nav aria-label="Operação e ajuda" className="flex flex-wrap gap-4 px-4 pt-4 text-sm font-semibold text-app-brand-ink sm:px-7"><Link className="inline-flex min-h-11 items-center underline" href="/admin/pendencias?area=atendimento">Pendências de atendimento</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/documentacao">Gerenciar artigos de ajuda</Link></nav><SupportCenter role="admin" before={antes} selected={chamado} status={status} /></>;
}
