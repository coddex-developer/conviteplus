"use client";
import {useConfirmAction} from "@/components/ui/use-confirm-action";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Check, Clock3, Gift, MoreHorizontal, Plus, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type GiftItem } from "@/components/gift-list";
import { GiftTypeIcon } from "@/components/gift-type-icon";
import { Field, Input } from "@/components/ui/field";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { GiftEditor, giftPayload, type GiftDraft } from "@/components/organizer/gift-editor";

function AssistedGiftDialog({ eventId, item, onClose, onReserve }: { eventId: string; item: GiftItem; onClose: () => void; onReserve: (guestId: string) => Promise<boolean> }) {
  const [query,setQuery] = useState("");
  const [rows,setRows] = useState<{id:string;name:string}[]>([]);
  const [selected,setSelected] = useState("");
  const [pending,setPending] = useState(false);
  const [searched,setSearched] = useState(false);
  const [error,setError] = useState("");
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true); setError(""); setSelected(""); setRows([]);
    try {
      const response = await fetch(`/api/organizador/eventos/${eventId}/presentes?q=${encodeURIComponent(query.trim())}`, { cache: "no-store" });
      const data = await response.json() as {guests?: {id:string;name:string}[]; message?: string};
      if (!response.ok) throw new Error(data.message ?? "Não foi possível buscar.");
      setRows(data.guests ?? []); setSearched(true);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível buscar."); }
    finally { setPending(false); }
  }
  async function reserve() {
    if (!selected || pending) return;
    setPending(true); setError("");
    try { if (await onReserve(selected)) onClose(); else setError("Não foi possível reservar. Confira a disponibilidade e tente novamente."); }
    finally { setPending(false); }
  }
  return <Dialog open onOpenChange={open=>{if(!open&&!pending)onClose()}}>
    <DialogContent className="sm:max-w-md">
      <DialogHeader><DialogTitle>Reservar para convidado</DialogTitle><DialogDescription>{item.name} · Para pessoas que ainda não têm conta vinculada. A reserva ficará na lista do evento.</DialogDescription></DialogHeader>
      <form onSubmit={search} className="flex items-end gap-2"><Field className="min-w-0 flex-1" label="Nome do convidado" htmlFor="assisted-guest-search"><Input id="assisted-guest-search" type="search" value={query} onChange={e=>setQuery(e.target.value)} maxLength={100} placeholder="Buscar pelo nome"/></Field><Button type="submit" disabled={pending}>Buscar</Button></form>
      {error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}
      {searched&&!rows.length&&<p className="text-sm text-app-ink-muted">Nenhum convidado sem conta encontrado. Adicione-o na lista de convidados primeiro.</p>}
      {rows.length>0&&<fieldset className="max-h-60 space-y-1 overflow-y-auto"><legend className="text-xs text-app-ink-muted">Escolha uma pessoa (até 30 resultados)</legend>{rows.map(row=><label key={row.id} className="flex min-h-11 items-center gap-2 rounded-app-lg border border-app-line p-2 text-sm"><Input type="radio" className="size-4 shrink-0 p-0" name="assisted-guest" value={row.id} checked={selected===row.id} onChange={()=>setSelected(row.id)}/><span className="break-words">{row.name}</span></label>)}</fieldset>}
      <Button type="button" disabled={pending||!selected} onClick={()=>void reserve()}>Confirmar reserva</Button>
    </DialogContent>
  </Dialog>;
}

export function OrganizerGifts({ eventId, items, archived }: { eventId: string; items: GiftItem[]; archived: boolean }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const router=useRouter();
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  const [query,setQuery]=useState("");
  const [filter,setFilter]=useState<"all"|"available"|"reserved"|"received"|"pix">("all");
  const [expanded,setExpanded]=useState<string|null>(null);
  const [assistedItem,setAssistedItem]=useState<GiftItem|null>(null);
  const physical=items.filter(item=>item.kind!=="pix");
  const totals=physical.reduce((sum,item)=>({available:sum.available+Math.max(0,item.available),reserved:sum.reserved+item.reserved,received:sum.received+item.received}),{available:0,reserved:0,received:0});
  const normalize=(text:string)=>text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
  const normalized=normalize(query.trim());
  const visible=items.filter(item=>{
    const matches=filter==="all"||(filter==="pix"?item.kind==="pix":item.kind!=="pix"&&item[filter]>0);
    return matches&&(!normalized||normalize([item.name,item.description,...item.reservations.map(r=>r.name),...item.receivedFrom.map(r=>r.name)].join(" ")).includes(normalized));
  });
  const [editor,setEditor]=useState<{item?:GiftDraft}|null>(null);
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


  return <div className="min-w-0 space-y-4">
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {([["available","Disponíveis",Gift],["reserved","Reservados",Clock3],["received","Recebidos",Check]] as const).map(([key,label,Icon])=><Button key={key} type="button" variant="outline" aria-pressed={filter===key} onClick={()=>setFilter(filter===key?"all":key)} className={"h-auto! min-w-0 flex-col items-start gap-1.5 whitespace-normal! rounded-xl! bg-app-surface px-2.5 py-3 text-left sm:p-4 "+(filter===key?"border-app-brand ring-1 ring-app-brand":"border-app-line")}>
        <Icon aria-hidden="true" className="size-4 text-app-ink-muted"/>
        <strong className="font-heading text-xl tabular-nums sm:text-2xl">{totals[key]}</strong>
        <span className="w-full break-words text-xs font-medium leading-tight text-app-ink-muted">{label}</span>
      </Button>)}
    </div>
    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1"><Input aria-label="Buscar presente ou convidado" placeholder="Buscar presentes ou convidados" className="min-w-0 w-full h-11!" value={query} onChange={event=>setQuery(event.target.value)}/></div>
      {!archived&&<Button type="button" className="h-11! w-full sm:w-auto" disabled={pending||items.length>=100} onClick={()=>setEditor({})}><Plus aria-hidden="true"/>Adicionar presente</Button>}
    </div>
    <div role="group" aria-label="Filtrar presentes" className="flex min-w-0 flex-wrap gap-1.5">
      {([["all","Todos"],["available","Disponíveis"],["reserved","Reservados"],["received","Recebidos"],["pix","Pix"]] as const).map(([key,label])=><Button key={key} size="sm" variant={filter===key?"default":"outline"} type="button" aria-pressed={filter===key} className="h-9! max-w-full rounded-lg! px-2.5" onClick={()=>setFilter(key)}>{label}</Button>)}
    </div>
    {message&&<p role="status" className="text-sm">{message}</p>}
    {!items.length&&<p className="rounded-xl border border-dashed border-app-line p-6 text-center text-sm text-app-ink-muted">Adicione um presente físico ou uma contribuição Pix para começar.</p>}
    {items.length>0&&!visible.length&&<p className="rounded-xl border border-dashed border-app-line p-6 text-center text-sm text-app-ink-muted">Nenhum presente encontrado.</p>}
    <ul className="grid min-w-0 items-start gap-3 xl:grid-cols-2">
      {visible.map(item=>{
        const index=items.findIndex(row=>row.id===item.id);
        const pix=item.kind==="pix", open=expanded===item.id;
        return <li key={item.id} className="min-w-0 space-y-3 rounded-xl border border-app-line bg-app-surface p-3 shadow-app-xs sm:p-4">
          <div className="flex min-w-0 items-start gap-3">
            {item.image?<div role="img" aria-label={item.name} className="size-14 shrink-0 rounded-app-lg sm:size-20 bg-app-surface-muted bg-cover bg-center" style={{backgroundImage:"url("+JSON.stringify(item.image)+")"}}/>:<span className="grid size-14 shrink-0 place-items-center rounded-app-lg sm:size-20 bg-app-surface-muted"><GiftTypeIcon kind={item.kind}/></span>}
            <div className="min-w-0 flex-1">
              <p className="text-xs text-app-ink-muted">{pix?"Presente via Pix":"Presente físico"}</p>
              <h3 className="mt-1 [overflow-wrap:anywhere] font-semibold">{item.name}</h3>
              {item.description&&<p className="mt-1 [overflow-wrap:anywhere] text-sm text-app-ink-muted">{item.description}</p>}
              {pix?<p className="mt-1 text-xs text-app-ink-muted">{item.suggestedAmount?"Valor sugerido: "+(item.suggestedAmount/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"Valor livre"}</p>:<div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                {item.available>0&&<span className="rounded-full bg-app-success-soft px-2 py-1 text-app-success-ink">{item.available===1?"1 disponível":item.available+" disponíveis"}</span>}
                {item.reserved>0&&<span className="rounded-full bg-app-brand-soft px-2 py-1 text-app-brand-ink">{item.reserved===1?"1 reservado":item.reserved+" reservados"}</span>}
                {item.received>0&&<span className="rounded-full bg-app-surface-muted px-2 py-1 text-app-ink-muted">{item.received===1?"1 recebido":item.received+" recebidos"}</span>}
              </div>}
            </div>
            {!archived&&<Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={"Ações de "+item.name} aria-expanded={open} onClick={()=>setExpanded(open?null:item.id)}><MoreHorizontal aria-hidden="true"/></Button>}
          </div>
          {pix?<p className="text-xs text-app-ink-muted">Transferência direta · sem reserva ou confirmação automática</p>:<>
            {item.reservations.length>0&&<section className="space-y-2 border-t border-app-line pt-3">
              <h4 className="text-xs font-semibold text-app-ink-muted">Reservado por</h4>
              {item.reservations.map(reservation=><div key={reservation.id} className="flex flex-wrap items-center gap-2 rounded-app-lg bg-app-surface-muted p-2">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-app-brand-soft text-app-brand-ink"><UserRound aria-hidden="true" className="size-4"/></span>
                <div className="min-w-0 flex-1"><p className="[overflow-wrap:anywhere] text-sm font-semibold">{reservation.name}</p><p className="text-xs text-app-ink-muted">{reservation.assisted ? "Reserva assistida · " : ""}Aguardando entrega{reservation.reservedAt ? " · "+new Date(reservation.reservedAt).toLocaleDateString("pt-BR") : ""}</p></div>
                {!archived&&<Button size="sm" variant="outline" className="h-9! w-full sm:w-auto" disabled={pending} onClick={async()=>{if(await confirmAction("Confirma o recebimento do presente de "+reservation.name+"?",{title:"Confirmar recebimento",confirmLabel:"Confirmar"}))void change({action:"receive",id:item.id,reservationId:reservation.id})}}><Check aria-hidden="true"/>Confirmar recebido</Button>}
                {!archived&&reservation.canRelease&&<Button type="button" size="sm" variant="ghost" disabled={pending} onClick={async()=>{if(await confirmAction("Liberar a reserva de "+reservation.name+"?",{title:"Liberar reserva",confirmLabel:"Liberar"}))void change({action:"releaseAssisted",id:item.id,reservationId:reservation.id})}}>Liberar reserva</Button>}
              </div>)}
            </section>}
            {item.received>0&&<section className="space-y-2 border-t border-app-line pt-3">
              <h4 className="text-xs font-semibold text-app-ink-muted">Entregas confirmadas</h4>
              {item.receivedFrom.map(reservation=><div key={reservation.id} className="flex items-center gap-2 rounded-app-lg bg-app-success-soft p-2 text-app-success-ink"><Check aria-hidden="true" className="size-4 shrink-0"/><span className="min-w-0 break-words text-sm">{reservation.name}</span></div>)}
              {item.received>item.receivedFrom.length&&<p className="text-xs text-app-ink-muted">{item.received-item.receivedFrom.length} recebido(s) fora da lista</p>}
            </section>}
            {!item.reserved&&!item.received&&<p className="text-xs text-app-ink-muted">Ainda não há reservas.</p>}
          </>}
          {!archived&&open&&<div className="flex flex-wrap gap-2 border-t border-app-line pt-3">
            <Button size="sm" variant="outline" disabled={pending} onClick={()=>setEditor({item})}>Editar</Button>
            <Button size="sm" variant="outline" disabled={pending||index===0} onClick={()=>void change({action:"reorder",id:item.id,order:index-1})}>Subir</Button>
            <Button size="sm" variant="outline" disabled={pending||index===items.length-1} onClick={()=>void change({action:"reorder",id:item.id,order:index+1})}>Descer</Button>
            {!pix&&item.available>0&&<Button type="button" size="sm" variant="outline" disabled={pending} onClick={()=>setAssistedItem(item)}>Reservar para convidado</Button>}
            {!pix&&item.available>0&&<Button size="sm" variant="outline" disabled={pending} onClick={async()=>{if(await confirmAction("Registrar um presente recebido fora da lista?",{title:"Confirmar recebimento",confirmLabel:"Confirmar"}))void change({action:"receive",id:item.id})}}>Recebido fora da lista</Button>}
            {!item.reserved&&!item.received&&<Button size="sm" variant="ghost" disabled={pending} onClick={async()=>{if(await confirmAction("Remover este presente?",{title:"Remover presente",confirmLabel:"Remover"}))void change({action:"remove",id:item.id})}}>Remover</Button>}
          </div>}
        </li>;
      })}
    </ul>
    {editor&&<GiftEditor item={editor.item} onClose={()=>setEditor(null)} onSave={gift=>change(editor.item?.id?{action:"edit",id:editor.item.id,gift:giftPayload(gift)}:{action:"add",gift:giftPayload(gift)})}/>}
    {assistedItem&&<AssistedGiftDialog eventId={eventId} item={assistedItem} onClose={()=>setAssistedItem(null)} onReserve={guestId=>change({action:"reserveForGuest",id:assistedItem.id,guestId})}/>}
    {confirmationDialog}
  </div>;
}
