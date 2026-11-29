import { redirect } from "next/navigation";
import { SupportCenter } from "@/components/support/support-center";
import { hasValidAdminSession } from "@/lib/admin-auth";

export default async function Page({ searchParams }: {
  searchParams: Promise<{ antes?: string; situacao?: string; chamado?: string }>;
}) {
  if (!(await hasValidAdminSession())) redirect("/admin/entrar");
  const { antes, situacao, chamado } = await searchParams;
  const status = situacao === "open" || situacao === "answered" || situacao === "resolved" ? situacao : undefined;
  return <SupportCenter role="admin" before={antes} selected={chamado} status={status} />;
}
