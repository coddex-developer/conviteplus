"use client";

import { InvitationInput, InvitationTextarea } from "@/components/ui/invitation-controls";
import { useEffect, useState } from "react";
import { Gift } from "lucide-react";
import { GiftTypeIcon } from "@/components/gift-type-icon";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { readGiftList } from "@/lib/gift-list";

export type GiftItem = Awaited<ReturnType<typeof readGiftList>>[number];
type GiftResponse = { items: GiftItem[]; canReserve: boolean };

type DisplayGift = { name:string; description:string; quantity:number; image?:string; url?:string; kind?:"physical"|"pix"; pixKey?:string; pixQr?:string; pixCopyPaste?:string; suggestedAmount?:number; available?:number; reserved?:number; received?:number };
export function GiftItemSummary({ item }: { item: DisplayGift }) {
  return <>
    <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-app-ink-muted"><GiftTypeIcon kind={item.kind}/>{item.kind==="pix"?"Presente via Pix":"Presente físico"}</div>
    {item.image && <div role="img" aria-label={item.name} className="mb-3 aspect-[2/1] rounded-app-md bg-app-surface-muted bg-cover bg-center"
      style={{ backgroundImage: `url(${JSON.stringify(item.image)})` }} />}
    <h3 className="break-words font-semibold">{item.name}</h3>
    {item.description && <p className="mt-1 text-sm leading-5 text-app-ink-muted">{item.description}</p>}
    {item.kind==="pix"?<p className="mt-2 text-sm text-app-ink-muted">{item.suggestedAmount?("Valor sugerido: "+(item.suggestedAmount/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})):"Contribuição de valor livre"}</p>:<p className="mt-1 text-xs text-app-ink-muted">{item.available??item.quantity} disponíveis{item.reserved!==undefined&&` · ${item.reserved} reservados · ${item.received} recebidos`}</p>}
    {item.url && <a className="mt-2 inline-block text-sm underline underline-offset-4" href={item.url} target="_blank" rel="noopener noreferrer">Ver na loja</a>}
  </>;
}

export function PreviewGiftList({ items, embedded = false }: { items: DisplayGift[]; embedded?: boolean }) {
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
          <GiftItemSummary item={item}/>
          {item.kind==="pix"?<PixContribution item={item} preview/>:<Button type="button" className="mt-3" size="sm" variant="outline" disabled>Reservar presente</Button>}
        </li>
      ))}
    </ul>
  </section>;
}

function PixContribution({item,preview=false}:{item:DisplayGift;preview?:boolean}){
  const [open,setOpen]=useState(false);
  const [message,setMessage]=useState("");
  async function copy(value:string){try{await navigator.clipboard.writeText(value);setMessage("Copiado!");}catch{setMessage("Selecione e copie o código manualmente.");}}
  return <><Button type="button" size="sm" variant="outline" className="mt-3 w-full" onClick={()=>{setMessage("");setOpen(true)}}><GiftTypeIcon kind="pix"/>Presentear via Pix</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="gift-editor-dialog"><DialogHeader className="pr-8"><DialogTitle>{item.name}</DialogTitle><DialogDescription>{preview?"Demonstração da contribuição. Nenhum pagamento será realizado.":"Faça a transferência diretamente pelo aplicativo do seu banco. Confira o recebedor e o valor antes de confirmar."}</DialogDescription></DialogHeader>
      {item.pixQr&&<div className="mx-auto max-w-64 rounded-xl bg-white p-3"><img src={item.pixQr} alt="QR Code Pix informado pelo organizador" className="block w-full object-contain" referrerPolicy="no-referrer"/></div>}
      {item.suggestedAmount? <p className="text-center font-semibold">Valor sugerido: {(item.suggestedAmount/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"})}</p>:<p className="text-center text-sm">Escolha o valor da contribuição no seu banco, se o código permitir.</p>}
      {item.pixKey&&<div className="grid gap-2"><p className="text-xs font-semibold">Chave Pix</p><InvitationInput readOnly className="w-full rounded-lg border border-app-line p-2 text-sm" value={item.pixKey}/><Button type="button" variant="outline" disabled={preview} onClick={()=>void copy(item.pixKey!)}>Copiar chave Pix</Button></div>}
      {item.pixCopyPaste&&<div className="grid gap-2"><p className="text-xs font-semibold">Pix copia e cola</p><InvitationTextarea readOnly className="w-full rounded-lg border border-app-line p-2 text-xs" rows={3} value={item.pixCopyPaste}/><Button type="button" disabled={preview} onClick={()=>void copy(item.pixCopyPaste!)}>Copiar código Pix</Button></div>}
      {message&&<p role="status" className="text-sm">{message}</p>}
      <p className="text-xs text-app-ink-muted">O ConvitePlus não processa nem confirma esse pagamento.</p>
    </DialogContent></Dialog></>;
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
    {!data.canReserve && data.items.some(item=>item.kind!=="pix") && <p className="text-sm text-app-ink-muted">Responda ao convite com seu e-mail para reservar um presente.</p>}
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.items.map((item) => <li className="min-w-0 rounded-app-lg border border-app-line p-3" key={item.id}>
        <GiftItemSummary item={item} />
        {item.kind==="pix"&&<PixContribution item={item}/>}
        {item.kind!=="pix" && data.canReserve && (item.mine || item.available > 0) && <Button type="button" className="mt-3 block" size="sm" variant="outline" disabled={pending}
          onClick={() => void change(item)}>{item.mine ? "Liberar minha reserva" : "Reservar presente"}</Button>}
      </li>)}
    </ul>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
