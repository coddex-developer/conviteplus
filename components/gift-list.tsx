"use client";

import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { readGiftList } from "@/lib/gift-list";

export type GiftItem = Awaited<ReturnType<typeof readGiftList>>[number];
type GiftResponse = { items: GiftItem[]; canReserve: boolean };

export function GiftItemSummary({ item }: { item: GiftItem }) {
  return <>
    {item.image && <div role="img" aria-label={item.name} className="mb-3 aspect-[2/1] rounded-app-md bg-app-surface-muted bg-cover bg-center"
      style={{ backgroundImage: `url(${JSON.stringify(item.image)})` }} />}
    <h3 className="break-words font-semibold">{item.name}</h3>
    {item.description && <p className="mt-1 text-sm leading-5 text-app-ink-muted">{item.description}</p>}
    <p className="mt-1 text-xs text-app-ink-muted">{item.available} disponíveis · {item.reserved} reservados · {item.received} recebidos</p>
    {item.url && <a className="mt-2 inline-block text-sm underline underline-offset-4" href={item.url} target="_blank" rel="noopener noreferrer">Ver presente</a>}
  </>;
}

export function PreviewGiftList({ items, embedded = false }: { items: { name: string; description: string; quantity: number }[]; embedded?: boolean }) {
  if (!items.length) return (
    <section className="mb-6 rounded-app-xl border border-dashed border-app-line p-4 text-sm text-app-ink-muted">
      A lista de presentes aparecerá aqui quando houver itens.
    </section>
  );
  return <section className={embedded ? "space-y-3" : "mb-6 space-y-3 rounded-app-xl border border-app-line bg-app-surface p-4"}>
    {!embedded && <h2 className="flex items-center gap-2 font-heading text-xl font-semibold"><Gift aria-hidden="true" /> Lista de presentes</h2>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item, index) => (
        <li key={`${item.name}-${index}`} className="rounded-app-lg border border-app-line p-3">
          <h3 className="font-semibold">{item.name}</h3>
          {item.description && <p className="mt-1 text-sm text-app-ink-muted">{item.description}</p>}
          <p className="mt-2 text-xs text-app-ink-muted">{item.quantity} disponível(eis) · prévia sem reserva</p>
          <Button type="button" className="mt-3" size="sm" variant="outline" disabled>Reservar presente</Button>
        </li>
      ))}
    </ul>
  </section>;
}

export function GuestGiftList({ eventId, token, responded, embedded = false }: { eventId: string; token: string; responded: boolean; embedded?: boolean }) {
  const [data, setData] = useState<GiftResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const endpoint = `/api/rsvp/${eventId}/presentes`;

  useEffect(() => {
    const controller = new AbortController();
    function refresh() {
      if (document.visibilityState === "hidden") return;
      void fetch(endpoint, { headers: { "X-Invitation-Token": token }, signal: controller.signal })
        .then(async (response) => { if (!response.ok) throw new Error("Não foi possível carregar a lista."); const latest = await response.json(); if (!controller.signal.aborted) setData(latest); })
        .catch((error) => {
          if (!controller.signal.aborted) {
            console.error("Não foi possível atualizar a lista de presentes:", error);
            setMessage("Não foi possível atualizar a lista. Tente novamente.");
          }
        });
    }

    refresh();
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [endpoint, token, responded]);

  async function change(item: GiftItem) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(endpoint, { method: "POST",
        headers: { "Content-Type": "application/json", "X-Invitation-Token": token },
        body: JSON.stringify({ id: item.id, action: item.mine ? "release" : "reserve" }) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 409) {
          const latest = await fetch(endpoint, { headers: { "X-Invitation-Token": token } });
          if (latest.ok) setData(await latest.json());
        }
        throw new Error(result.message);
      }
      setData(result);
      setMessage(item.mine ? "Reserva liberada." : "Presente reservado.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "A reserva não pôde ser alterada."); }
    finally { setPending(false); }
  }

  if (!data) return embedded ? <p role="status" className="text-sm text-app-ink-muted">{message || "Carregando presentes…"}</p> : null;
  if (!data.items.length) return embedded ? <p className="text-sm text-app-ink-muted">Nenhum presente disponível na lista.</p> : null;
  return <section className={embedded ? "space-y-3" : "mb-6 space-y-3 rounded-app-xl border border-app-line bg-app-surface p-4"}>
    {!embedded && <h2 className="flex items-center gap-2 font-heading text-xl font-semibold"><Gift aria-hidden="true" /> Lista de presentes</h2>}
    {!data.canReserve && <p className="text-sm text-app-ink-muted">Responda ao convite com seu e-mail para reservar um presente.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.items.map((item) => <li className="min-w-0 rounded-app-lg border border-app-line p-3" key={item.id}>
        <GiftItemSummary item={item} />
        {data.canReserve && (item.mine || item.available > 0) && <Button type="button" className="mt-3 block" size="sm" variant="outline" disabled={pending}
          onClick={() => void change(item)}>{item.mine ? "Liberar minha reserva" : "Reservar presente"}</Button>}
      </li>)}
    </ul>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
