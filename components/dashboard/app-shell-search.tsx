"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ControlInput } from "@/components/ui/controls";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { shellDestinations, type ShellNavigation } from "./app-shell-navigation";

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");

export function AppShellSearch({ navigation, open, onOpenChange, restoreFocus }: {
  navigation: ShellNavigation;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  restoreFocus: () => HTMLElement | null;
}) {
  const router = useRouter(), id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(0);
  const words = normalize(query).trim().split(/\s+/).filter(Boolean);
  const results = shellDestinations(navigation).filter(item => words.every(word => normalize(item.label + " " + item.group).includes(word)));
  const active = Math.min(selected, Math.max(0, results.length - 1));
  useEffect(() => {
    if (open) document.getElementById(`${id}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, id, active]);

  function changeOpen(next: boolean) {
    if (!next) { setQuery(""); setSelected(0); }
    onOpenChange(next);
  }
  function keyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length) setSelected((active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length);
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      changeOpen(false);
      router.push(results[active].href);
    }
  }
  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogContent initialFocus={input} finalFocus={restoreFocus} className="sm:max-w-xl">
      <DialogHeader>
        <DialogTitle>Buscar no painel</DialogTitle>
        <DialogDescription>Encontre as páginas disponíveis no seu perfil. Use as setas e Enter para abrir.</DialogDescription>
      </DialogHeader>
      <ControlInput ref={input} aria-label="Buscar páginas" placeholder="Nome da página…" value={query} onChange={event => { setQuery(event.target.value); setSelected(0); }} onKeyDown={keyboard}
        role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls={id} aria-activedescendant={results.length ? `${id}-${active}` : undefined} autoComplete="off" />
      <p className="sr-only" role="status">{results.length} resultado(s)</p>
      <div role="listbox" id={id} aria-label="Páginas disponíveis" className="max-h-[min(50dvh,24rem)] space-y-1 overflow-y-auto overscroll-contain">
        {results.map(({ href, label, group, icon: Icon }, index) => <Link key={href} id={`${id}-${index}`} href={href} role="option" aria-selected={active === index}
          onMouseMove={() => setSelected(index)} onFocus={() => setSelected(index)} onClick={() => changeOpen(false)}
          className={`flex min-h-12 items-center gap-3 rounded-app-lg px-3 py-2 focus-visible:outline-2 focus-visible:outline-app-ring ${active === index ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink hover:bg-app-surface-muted"}`}>
          <Icon aria-hidden="true" className="size-5 shrink-0" /><span className="min-w-0"><span className="block font-medium">{label}</span><span className="block text-xs text-app-ink-muted">{group}</span></span>
        </Link>)}
      </div>
      {!results.length && <p className="text-sm text-app-ink-muted">Nenhuma página encontrada. Tente outro nome.</p>}
    </DialogContent>
  </Dialog>;
}
