import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { AppSurface } from "@/components/ui/app-surfaces";
import { queueCountLabel, type AdminQueue } from "../admin-navigation";

export function AdminWorkQueue({ rows }: { rows: AdminQueue[] }) {
  if (!rows.length) return <AppSurface className="p-5"><h2 className="font-heading text-xl font-semibold">Nenhuma pendência neste filtro</h2><p className="mt-2 text-app-ink-muted">Confira todas as filas para consultar também as que estão zeradas.</p><Link href="/admin/pendencias?estado=todas" className="inline-flex min-h-11 items-center font-semibold text-app-brand-ink underline">Ver todas as filas</Link></AppSurface>;
  return <ul className="divide-y divide-app-line overflow-hidden rounded-app-xl border border-app-line bg-app-surface">
    {rows.map(row => <li key={row.id} className="grid gap-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-heading text-lg font-semibold">{row.title}</h2>{row.environment && <span className="rounded-full bg-app-surface-muted px-2 py-1 text-xs text-app-ink-muted">{row.environment === "test" ? "Teste · sem receita real" : "Produção"}</span>}</div><p className="mt-1 max-w-2xl text-sm text-app-ink-muted">{row.detail}</p></div>
      <div className="flex flex-wrap items-center justify-between gap-4 lg:min-w-64 lg:justify-end"><span className={`font-semibold tabular-nums ${row.count === null ? "text-app-warning-ink text-sm" : "text-2xl"}`}>{queueCountLabel(row)}</span><Link href={row.href} className="inline-flex min-h-11 items-center gap-2 rounded-app-lg border border-app-line px-3 text-sm font-semibold text-app-brand-ink hover:bg-app-brand-soft">{row.action}<ArrowRight className="size-4" aria-hidden="true" /></Link></div>
    </li>)}
  </ul>;
}
