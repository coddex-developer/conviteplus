"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { GiftItemSummary, type GiftItem } from "@/components/gift-list";

export function OrganizerGifts({ eventId, items, archived }: { eventId: string; items: GiftItem[]; archived: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  async function change(body: Record<string, unknown>) {
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/presentes`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setMessage("Lista atualizada.");
      router.refresh();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível atualizar a lista.");
      return false;
    } finally { setPending(false); }
  }

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const gift = { name: data.get("name"), quantity: Number(data.get("quantity")), image: data.get("image"), url: data.get("url") };
    if (await change({ action: "add", gift })) form.reset();
  }

  return <div className="space-y-5">
    {!archived && <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
      <summary className="cursor-pointer font-heading font-semibold">Adicionar presente</summary>
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={add}>
        <Field htmlFor="gift-name" label="Nome" required><Input id="gift-name" name="name" minLength={2} maxLength={100} required /></Field>
        <Field htmlFor="gift-quantity" label="Quantidade" required><Input id="gift-quantity" type="number" name="quantity" min={1} max={100} defaultValue={1} required /></Field>
        <Field htmlFor="gift-url" label="Link do produto"><Input id="gift-url" type="url" name="url" pattern="https://.+" maxLength={1024} /></Field>
        <Field htmlFor="gift-image" label="Link da foto"><Input id="gift-image" type="url" name="image" pattern="https://.+" maxLength={1024} /></Field>
        <div><Button disabled={pending} type="submit">Adicionar à lista</Button></div>
      </form>
    </details>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {!items.length && <p className="text-sm text-app-ink-muted">Adicione os presentes que gostaria de receber. A lista aparece no convite publicado.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => <li key={item.id} className="min-w-0 space-y-2 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs">
        <GiftItemSummary item={item} />
        {item.reservations.map((reservation) => <div key={reservation.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-app-line pt-2">
          <span className="text-sm">{reservation.name}</span>
          {!archived && <Button size="sm" variant="outline" disabled={pending} onClick={() => void change({ action: "receive", id: item.id, reservationId: reservation.id })}>Confirmar recebido</Button>}
        </div>)}
        {item.receivedFrom.map((reservation) => <p key={reservation.id} className="border-t border-app-line pt-2 text-sm text-app-ink-muted">
          Recebido de {reservation.name}
        </p>)}
        {!archived && <div className="flex flex-wrap gap-2">
          {item.available > 0 && <Button size="sm" variant="outline" disabled={pending} onClick={() => void change({ action: "receive", id: item.id })}>Recebido fora da lista</Button>}
          {!item.reserved && !item.received && <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
            if (window.confirm("Remover este presente da lista?")) void change({ action: "remove", id: item.id });
          }}>Remover</Button>}
        </div>}
      </li>)}
    </ul>
  </div>;
}
