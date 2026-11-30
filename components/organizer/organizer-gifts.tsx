"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { GiftItemSummary, type GiftItem } from "@/components/gift-list";

function EditableGift({ item, pending, onSave }: {
  item: GiftItem; pending: boolean; onSave: (gift: Record<string, unknown>) => void;
}) {
  return <details className="border-t border-app-line pt-2">
    <summary className="cursor-pointer text-sm font-medium text-app-brand-ink">Editar presente</summary>
    <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSave({
        action: "edit",
        id: item.id,
        gift: {
          name: data.get("name"),
          description: data.get("description") ?? "",
          quantity: Number(data.get("quantity")),
          image: data.get("image") ?? "",
          url: data.get("url") ?? "",
        },
      });
    }}>
      <Field htmlFor={`gift-edit-name-${item.id}`} label="Nome" required><Input id={`gift-edit-name-${item.id}`} name="name" minLength={2} maxLength={100} required defaultValue={item.name} /></Field>
      <Field htmlFor={`gift-edit-quantity-${item.id}`} label="Quantidade" required><Input id={`gift-edit-quantity-${item.id}`} name="quantity" type="number" min={1} max={100} required defaultValue={item.quantity} /></Field>
      <Field htmlFor={`gift-edit-description-${item.id}`} label="Descrição" className="sm:col-span-2"><Input id={`gift-edit-description-${item.id}`} name="description" maxLength={300} defaultValue={item.description} /></Field>
      <Field htmlFor={`gift-edit-url-${item.id}`} label="Link do produto"><Input id={`gift-edit-url-${item.id}`} name="url" type="url" maxLength={1024} defaultValue={item.url} /></Field>
      <Field htmlFor={`gift-edit-image-${item.id}`} label="Link da foto"><Input id={`gift-edit-image-${item.id}`} name="image" type="url" maxLength={1024} defaultValue={item.image} /></Field>
      <div className="sm:col-span-2"><Button type="submit" size="sm" disabled={pending}>Salvar presente</Button></div>
    </form>
  </details>;
}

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
    const gift = { name: data.get("name"), description: data.get("description") ?? "", quantity: Number(data.get("quantity")), image: data.get("image"), url: data.get("url") };
    if (await change({ action: "add", gift })) form.reset();
  }

  return <div className="space-y-5">
    {!archived && <details className="rounded-[1.75rem] border border-app-line bg-app-surface p-5 shadow-app-xs">
      <summary className="cursor-pointer font-heading font-semibold">Adicionar presente</summary>
      <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={add}>
        <Field htmlFor="gift-name" label="Nome" required><Input id="gift-name" name="name" minLength={2} maxLength={100} required /></Field>
        <Field htmlFor="gift-quantity" label="Quantidade" required><Input id="gift-quantity" type="number" name="quantity" min={1} max={100} defaultValue={1} required /></Field>
        <Field htmlFor="gift-description" label="Descrição" className="sm:col-span-2"><Input id="gift-description" name="description" maxLength={300} placeholder="Ex.: Para crianças de até dois anos" /></Field>
        <Field htmlFor="gift-url" label="Link do produto"><Input id="gift-url" type="url" name="url" pattern="https://.+" maxLength={1024} /></Field>
        <Field htmlFor="gift-image" label="Link da foto"><Input id="gift-image" type="url" name="image" pattern="https://.+" maxLength={1024} /></Field>
        <div><Button disabled={pending} type="submit">Adicionar à lista</Button></div>
      </form>
    </details>}
    {message && <p role="status" className="text-sm">{message}</p>}
    {!items.length && <p className="text-sm text-app-ink-muted">Adicione os presentes que gostaria de receber. A lista aparece no convite publicado.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {items.map((item, index) => <li key={item.id} className="min-w-0 space-y-2 rounded-[1.25rem] border border-app-line bg-app-surface p-4 shadow-app-xs">
        <GiftItemSummary item={item} />
        {item.reservations.map((reservation) => <div key={reservation.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-app-line pt-2">
          <span className="text-sm">{reservation.name}</span>
          {!archived && <Button size="sm" variant="outline" disabled={pending} onClick={() => void change({ action: "receive", id: item.id, reservationId: reservation.id })}>Confirmar recebido</Button>}
        </div>)}
        {item.receivedFrom.map((reservation) => <p key={reservation.id} className="border-t border-app-line pt-2 text-sm text-app-ink-muted">
          Recebido de {reservation.name}
        </p>)}
        {!archived && <EditableGift item={item} pending={pending} onSave={(body) => void change(body)} />}
        {!archived && <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={pending || index === 0} onClick={() => void change({ action: "reorder", id: item.id, order: index - 1 })}>Subir</Button>
          <Button size="sm" variant="outline" disabled={pending || index === items.length - 1} onClick={() => void change({ action: "reorder", id: item.id, order: index + 1 })}>Descer</Button>
          {item.available > 0 && <Button size="sm" variant="outline" disabled={pending} onClick={() => void change({ action: "receive", id: item.id })}>Recebido fora da lista</Button>}
          {!item.reserved && !item.received && <Button size="sm" variant="ghost" disabled={pending} onClick={() => {
            if (window.confirm("Remover este presente da lista?")) void change({ action: "remove", id: item.id });
          }}>Remover</Button>}
        </div>}
      </li>)}
    </ul>
  </div>;
}
