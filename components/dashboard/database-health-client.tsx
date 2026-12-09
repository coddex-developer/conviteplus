"use client";
import { AppPage, AppSurface } from "@/components/ui/app-surfaces";
import Link from "next/link";

import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Database, HardDrive, RefreshCw, Server, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";

type Health = {
  status: "healthy" | "degraded";
  checkedAt: string;
  latencyMs: number;
  database: string;
  collections: number;
  objects: number;
  dataSize: number;
  indexSize: number;
  storageSize: number;
  documentCollections: { label: string; collection: string; documents: number }[];
  activity: { date: string; events: number; guests: number; users: number }[];
};

function bytes(value: number) {
  if (value < 1024) return `${value} B`;
  if (value < 1024 ** 2) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 ** 3) return `${(value / 1024 ** 2).toFixed(1)} MB`;
  return `${(value / 1024 ** 3).toFixed(2)} GB`;
}

function shortDate(value: string) {
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`));
}

function BarChart({ rows }: { rows: Health["documentCollections"] }) {
  const max = Math.max(1, ...rows.map((row) => row.documents));
  return <div className="space-y-4" aria-label="Documentos por coleção">
    {rows.map((row) => (
      <div key={row.collection} className="space-y-1.5">
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="font-medium text-app-ink">{row.label}</span>
          <span className="tabular-nums text-app-ink-muted">{row.documents.toLocaleString("pt-BR")}</span>
        </div>
        <div className="h-2.5 overflow-hidden rounded-full bg-app-surface-muted">
          <div className="h-full rounded-full bg-gradient-to-r from-app-brand to-app-brand-strong" style={{ width: `${(row.documents / max) * 100}%` }} />
        </div>
      </div>
    ))}
  </div>;
}

function ActivityChart({ rows }: { rows: Health["activity"] }) {
  const series = [
    { key: "events" as const, label: "Eventos", color: "var(--app-brand)" },
    { key: "guests" as const, label: "Convidados", color: "var(--app-success)" },
    { key: "users" as const, label: "Usuários", color: "var(--app-accent)" },
  ];
  const width = 640;
  const height = 220;
  const max = Math.max(1, ...rows.flatMap((row) => series.map(({ key }) => row[key])));
  const point = (rowIndex: number, value: number) => {
    const x = 24 + (rowIndex * (width - 48)) / Math.max(1, rows.length - 1);
    const y = 20 + (1 - value / max) * (height - 58);
    return `${x},${y}`;
  };
  return <>
    <div className="mb-4 flex flex-wrap gap-4 text-xs text-app-ink-muted">
      {series.map((item) => <span key={item.key} className="flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: item.color }} />{item.label}</span>)}
    </div>
    <svg className="h-auto w-full overflow-visible" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Novos registros nos últimos sete dias">
      {[0, 0.5, 1].map((ratio) => <line key={ratio} x1="24" x2={width - 24} y1={20 + ratio * (height - 58)} y2={20 + ratio * (height - 58)} stroke="currentColor" strokeOpacity=".1" />)}
      {series.map((item) => <g key={item.key}>
        <polyline fill="none" points={rows.map((row, index) => point(index, row[item.key])).join(" ")} stroke={item.color} strokeLinecap="round" strokeLinejoin="round" strokeWidth="4" />
        {rows.map((row, index) => <circle key={`${item.key}-${row.date}`} cx={point(index, row[item.key]).split(",")[0]} cy={point(index, row[item.key]).split(",")[1]} fill={item.color} r="4" />)}
      </g>)}
      {rows.map((row, index) => <text key={row.date} x={point(index, 0).split(",")[0]} y={height - 10} textAnchor="middle" className="fill-current text-[11px] text-app-ink-muted">{shortDate(row.date)}</text>)}
    </svg>
    <details className="mt-4 border-t border-app-line pt-3"><summary className="min-h-11 cursor-pointer font-semibold text-app-brand-ink">Valores da atividade por dia</summary><div className="overflow-x-auto"><table className="w-full text-left text-sm"><caption className="sr-only">Novos registros nos últimos sete dias</caption><thead><tr><th scope="col" className="p-2">Data</th>{series.map(item => <th key={item.key} scope="col" className="p-2">{item.label}</th>)}</tr></thead><tbody>{rows.map(row => <tr key={row.date} className="border-t border-app-line"><th scope="row" className="p-2 font-normal">{shortDate(row.date)}</th>{series.map(item => <td key={item.key} className="p-2 tabular-nums">{row[item.key].toLocaleString("pt-BR")}</td>)}</tr>)}</tbody></table></div></details>
  </>;
}

export function DatabaseHealthClient() {
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const currentRequest = useRef<AbortController | null>(null);
  const load = useCallback(async (notify = false) => {
    currentRequest.current?.abort();
    const controller = new AbortController();
    currentRequest.current = controller;
    setLoading(true);
    try {
      const response = await fetch("/api/admin/saude", { cache: "no-store", signal: controller.signal });
      const data = await response.json() as Health | { message?: string };
      if (!response.ok || !("status" in data)) throw new Error("message" in data ? data.message : "Falha ao consultar o banco.");
      setHealth(data);
      setError(null);
      if (notify) toast.success("Métricas atualizadas");
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof Error ? error.message : "Tente novamente.";
      setError(message);
      if (notify) toast.error("Consulta indisponível", { description: message });
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = window.setTimeout(() => void load(), 0);
    const timer = window.setInterval(() => void load(), 30_000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
      currentRequest.current?.abort();
    };
  }, [load]);

  const capacity = (health?.dataSize ?? 0) + (health?.indexSize ?? 0);
  const dataPercent = capacity ? (health!.dataSize / capacity) * 100 : 0;
  return <AppPage as="section" className="space-y-6 p-4 sm:p-7">
    <PageHeader eyebrow="Infraestrutura" title="Saúde do banco" description="Métricas consultadas ao vivo no MongoDB, atualizadas a cada 30 segundos."
      actions={<Button onClick={() => void load(true)} disabled={loading} variant="outline"><RefreshCw className={loading ? "animate-spin" : ""} />Atualizar</Button>} />
    <nav aria-label="Diagnóstico da plataforma" className="flex flex-wrap gap-4 text-sm font-semibold text-app-brand-ink"><Link className="inline-flex min-h-11 items-center underline" href="/admin/prontidao">Conferir segurança e prontidão</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/ingressos#operacao">Ver rotinas de ingressos</Link><Link className="inline-flex min-h-11 items-center underline" href="/admin/pendencias">Consultar pendências</Link></nav>
    <div role="status" className={`flex items-center gap-3 rounded-app-xl border p-4 ${!error && health?.status === "healthy" ? "border-app-success bg-app-success-soft text-app-success-ink" : "border-app-warning bg-app-warning-soft text-app-warning-ink"}`}>
      <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${!error && health?.status === "healthy" ? "bg-app-success" : "bg-app-warning"} ${loading ? "animate-pulse" : ""}`} />
      <div><p className="font-semibold">{error ? "Última consulta falhou" : loading && !health ? "Conectando ao banco…" : health?.status === "healthy" ? "MongoDB respondeu à consulta" : "Não foi possível confirmar a saúde"}</p>
        {error && <p className="mt-1 text-sm">{error} {health ? "Os valores abaixo são da última leitura bem-sucedida." : "Use Atualizar para tentar novamente."}</p>}
        {health && <p className="mt-1 text-xs">{health.database} · última leitura bem-sucedida {new Date(health.checkedAt).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</p>}</div>
    </div>
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="Latência" value={health ? `${health.latencyMs} ms` : "—"} hint="Ping de banco + estatísticas" icon={<Timer className="size-4" />} />
      <Stat label="Coleções" value={health?.collections.toLocaleString("pt-BR") ?? "—"} hint="No banco atual" icon={<Database className="size-4" />} />
      <Stat label="Documentos" value={health?.objects.toLocaleString("pt-BR") ?? "—"} hint="Contagem reportada pelo MongoDB" icon={<Server className="size-4" />} />
      <Stat label="Armazenamento" value={health ? bytes(health.storageSize) : "—"} hint={health ? `${bytes(health.dataSize)} de dados + ${bytes(health.indexSize)} de índices` : "Leitura em andamento"} icon={<HardDrive className="size-4" />} />
    </div>
    {health && <div className="grid gap-5 xl:grid-cols-[1.25fr_.75fr]">
      <AppSurface as="section" className="p-5">
        <div className="mb-5"><p className="flex items-center gap-2 font-heading text-lg font-semibold"><Activity className="size-4 text-app-brand-ink" />Atividade nos últimos 7 dias</p><p className="mt-1 text-sm text-app-ink-muted">Novos registros reais por data de criação.</p></div>
        <ActivityChart rows={health.activity} />
      </AppSurface>
      <AppSurface as="section" className="p-5">
        <h2 className="font-heading text-lg font-semibold">Uso de armazenamento</h2>
        <div className="my-6 flex items-center justify-center">
          <div className="grid size-40 place-items-center rounded-full" style={{ background: `conic-gradient(var(--app-brand) 0 ${dataPercent}%, var(--app-brand-soft) ${dataPercent}% 100%)` }}>
            <div className="grid size-28 place-items-center rounded-full bg-app-surface text-center"><span><strong className="block text-xl">{bytes(capacity)}</strong><span className="text-xs text-app-ink-muted">dados + índices</span></span></div>
          </div>
        </div>
        <div className="grid gap-2 text-sm"><p className="flex justify-between"><span className="text-app-ink-muted">Dados</span><strong>{bytes(health.dataSize)}</strong></p><p className="flex justify-between"><span className="text-app-ink-muted">Índices</span><strong>{bytes(health.indexSize)}</strong></p></div>
      </AppSurface>
      <AppSurface as="section" className="p-5 xl:col-span-2">
        <h2 className="mb-5 font-heading text-lg font-semibold">Distribuição de documentos</h2>
        <BarChart rows={health.documentCollections} />
      </AppSurface>
    </div>}
  </AppPage>;
}
