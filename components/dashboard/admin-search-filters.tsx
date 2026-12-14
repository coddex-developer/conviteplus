"use client";

import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import { useState, type FormEvent } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

type Filter = { name: string; label: string; value: string; options: { value: string; label: string }[] };

export function AdminSearchFilters({ action, query, placeholder = "Pesquisar", filters, search: showSearch = true, queryName = "busca", compact = false }: {
  action: string; query: string; placeholder?: string; filters: Filter[]; search?: boolean; queryName?: string; compact?: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState(query);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const applied = Object.fromEntries(filters.map(filter => [filter.name, filter.value]));
  const count = filters.filter(filter => filter.value).length;
  function navigate(values: Record<string, string>) {
    const params = new URLSearchParams();
    if (search.trim()) params.set(queryName, search.trim());
    for (const [name, value] of Object.entries(values)) if (value) params.set(name, value);
    router.push(params.size ? action + "?" + params.toString() : action);
    setOpen(false);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    navigate(applied);
  }
  return <div className={"min-w-0 space-y-3 "+(compact?"":"p-3 sm:p-4")}><div className="flex min-w-0 items-center gap-2">
    {showSearch && <form action={action} onSubmit={submit} className="relative min-w-0 flex-1">
      <ControlInput aria-label={placeholder} name={queryName} value={search} onChange={event => setSearch(event.target.value)} maxLength={100} placeholder={placeholder} className="h-11 w-full min-w-0 rounded-app-lg border border-app-line bg-app-canvas pl-3 pr-11 text-base sm:text-sm" />
      <ControlButton type="submit" aria-label="Pesquisar" className="absolute inset-y-0 right-0 grid w-11 place-items-center text-app-ink-muted"><Search className="size-5" aria-hidden="true" /></ControlButton>
    </form>}
    <Dialog open={open} onOpenChange={next => { if (next) setDraft(applied); setOpen(next); }}>
      <DialogTrigger render={<Button type="button" variant="outline" className="h-11 shrink-0 gap-1.5 px-3" />}>
        <SlidersHorizontal className="size-4" aria-hidden="true" /><span>Filtros</span>{count > 0 && <span aria-label={count + " filtros ativos"} className="rounded-full bg-app-brand-soft px-1.5 text-xs text-app-brand-ink">{count}</span>}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader><DialogTitle>Filtros avançados</DialogTitle><DialogDescription>Refine os resultados sem ocupar espaço na lista.</DialogDescription></DialogHeader>
        <form onSubmit={event => { event.preventDefault(); navigate(draft); }} className="grid gap-4">
          {filters.map(filter => <label key={filter.name} className="grid gap-1 text-sm font-medium">{filter.label}<ControlSelect value={draft[filter.name] ?? ""} onChange={event => setDraft(previous => ({ ...previous, [filter.name]: event.target.value }))} className="min-h-11 w-full rounded-app-lg border border-app-line bg-app-canvas px-3 text-base sm:text-sm"><option value="">Todos</option>{filter.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</ControlSelect></label>)}
          <div className="flex flex-wrap justify-between gap-2 border-t border-app-line pt-4"><Button type="button" variant="outline" onClick={() => navigate({})}>Limpar filtros</Button><Button type="submit">Aplicar filtros</Button></div>
        </form>
      </DialogContent>
    </Dialog>
  </div>{count > 0 && <div aria-label="Filtros aplicados" className="flex flex-wrap gap-2">{filters.filter(filter => filter.value).map(filter => <Button key={filter.name} type="button" variant="outline" size="sm" onClick={() => navigate({ ...applied, [filter.name]: "" })}><span className="sr-only">Remover filtro </span>{filter.label}: {filter.options.find(option => option.value === filter.value)?.label ?? filter.value}<span aria-hidden="true">×</span></Button>)}</div>}</div>;
}
