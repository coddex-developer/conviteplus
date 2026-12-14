"use client";

import { InvitationInput, InvitationTextarea } from "@/components/ui/invitation-controls";
import { useEffect, useId, useState } from "react";
import { Check, Clock3, Gift, Search } from "lucide-react";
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

/** Decorative, theme-aware gift box; no remote image or guest information. */
export function GiftListHeaderArt() {
  const id = useId();
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 150 112" className="pointer-events-none absolute -right-2 -bottom-3 h-24 w-32 text-app-brand-ink sm:h-28 sm:w-40">
    <defs>
      <linearGradient id={id+"-box"} x1="0" x2="1" y1="0" y2="1"><stop stopColor="currentColor" stopOpacity=".08"/><stop offset="1" stopColor="currentColor" stopOpacity=".29"/></linearGradient>
      <linearGradient id={id+"-ribbon"} x1="0" x2="1" y1="0" y2="1"><stop stopColor="currentColor" stopOpacity=".92"/><stop offset="1" stopColor="currentColor" stopOpacity=".57"/></linearGradient>
    </defs>
    <g transform="rotate(-12 80 66)">
      <ellipse cx="80" cy="107" rx="49" ry="5" fill="currentColor" opacity=".10"/>
      <rect x="34" y="49" width="93" height="55" rx="6" fill={"url(#"+id+"-box)"} stroke="currentColor" strokeOpacity=".22"/>
      <rect x="28" y="42" width="105" height="20" rx="5" fill="var(--app-surface)" stroke="currentColor" strokeOpacity=".28"/>
      <path d="M70 42h18v62H70z" fill={"url(#"+id+"-ribbon)"}/>
      <path d="M78 42C40 42 33 10 52 12c15 2 23 16 27 26C86 17 103 4 116 12c19 12-10 31-31 30z" fill={"url(#"+id+"-ribbon)"}/>
      <path d="M79 38c-9-10-23-18-29-15m32 15c10-11 23-18 29-16" fill="none" stroke="currentColor" strokeOpacity=".35" strokeWidth="2" strokeLinecap="round"/>
      <rect x="72" y="35" width="17" height="13" rx="5" fill="currentColor"/>
      <path d="M77 45 62 77l-7-13-14 1 28-25m15 5 21 25 4-14 14-3-30-13" fill="currentColor" opacity=".69"/>
    </g>
  </svg>;
}

type PublicGift = DisplayGift & { id?: string; mine?: boolean };
type GiftStatus = "available" | "reserved" | "received" | "mine";
function giftStatus(item: PublicGift): GiftStatus {
  if (item.mine) return "mine";
  if ((item.available ?? item.quantity) > 0) return "available";
  return (item.reserved ?? 0) > 0 ? "reserved" : "received";
}
const statusText: Record<GiftStatus,string> = { available: "Disponível", reserved: "Reservado", received: "Recebido", mine: "Sua reserva" };
const statusOrder: Record<GiftStatus,number> = { mine: 0, available: 1, reserved: 2, received: 3 };

function GiftCards({ items, canReserve = false, pending = false, preview = false, onChange }: {
  items: PublicGift[]; canReserve?: boolean; pending?: boolean; preview?: boolean; onChange?: (item: PublicGift) => void;
}) {
  const [filter,setFilter]=useState<"all"|"available"|"reserved"|"received">("all");
  const [query,setQuery]=useState("");
  const pix=items.filter(item=>item.kind==="pix");
  const physical=items.filter(item=>item.kind!=="pix");
  const normalize=(text:string)=>text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR");
  const normalized=normalize(query.trim());
  const visible=physical.filter(item=>{
    return (filter==="all" || (filter==="available" && (item.available??item.quantity)>0) || (filter==="reserved" && ((item.reserved??0)>0 || item.mine)) || (filter==="received" && (item.received??0)>0)) &&
      (!normalized || normalize(item.name+" "+item.description).includes(normalized));
  }).sort((a,b)=>statusOrder[giftStatus(a)]-statusOrder[giftStatus(b)]);
  return <div className="min-w-0 space-y-3">
    {pix.map((item,index)=><article key={item.id??"pix-"+index} className="min-w-0 rounded-app-xl border border-app-line bg-app-brand-soft p-3 sm:flex sm:items-center sm:justify-between sm:gap-4">
      <div className="flex min-w-0 items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-surface"><GiftTypeIcon kind="pix"/></span>
        <div className="min-w-0"><h3 className="break-words font-semibold text-app-ink">{item.name || "Presente via Pix"}</h3>
          {item.description&&<p className="mt-1 break-words text-xs text-app-ink-muted">{item.description}</p>}
          <p className="mt-1 text-sm font-medium text-app-brand-ink">{item.suggestedAmount?"Valor sugerido: "+(item.suggestedAmount/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"Contribuição de valor livre"}</p>
        </div></div><div className="sm:shrink-0"><PixContribution item={item} preview={preview}/></div>
    </article>)}
    {(physical.length>1||filter!=="all"||query!=="")&&<div className="space-y-2">
      {(physical.length>4||query!=="")&&<label className="flex items-center gap-2 rounded-app-lg border border-app-line bg-app-surface px-3"><Search aria-hidden="true" className="size-4 shrink-0 text-app-ink-muted"/><InvitationInput aria-label="Buscar presentes" placeholder="Buscar presente..." className="min-h-11 min-w-0 flex-1 bg-transparent text-sm outline-none" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
      <div role="group" aria-label="Filtrar presentes" className="flex gap-1 overflow-x-auto pb-1">
        {([["all","Todos"],["available","Disponíveis"],["reserved","Reservados"],["received","Recebidos"]] as const).map(([value,label])=><Button key={value} type="button" size="sm" variant={filter===value?"default":"outline"} aria-pressed={filter===value} className="min-h-11 shrink-0 rounded-full px-3" onClick={()=>setFilter(value)}>{label}</Button>)}
      </div>
    </div>}
    {!preview&&!canReserve&&physical.some(item=>giftStatus(item)==="available")&&<p className="rounded-app-lg bg-app-surface-muted px-3 py-2 text-xs leading-5 text-app-ink-muted">Responda ao convite com seu e-mail para reservar um presente.</p>}
    <ul className="grid gap-2">
      {visible.map((item,index)=>{
        const status=giftStatus(item), unavailable=status==="reserved"||status==="received";
        const available=item.available??item.quantity;
        return <li key={item.id??item.name+"-"+index} data-gift-status={status} className={"relative flex min-w-0 overflow-hidden rounded-app-xl border border-app-line "+(unavailable?"bg-app-surface-muted":"bg-app-surface")}>
          {unavailable&&<span className={"flex w-6 shrink-0 rotate-180 items-center justify-center text-[10px] font-semibold uppercase tracking-wide [writing-mode:vertical-rl] "+(status==="received"?"bg-app-success-soft text-app-success-ink":"bg-app-line text-app-ink-muted")}>{statusText[status]}</span>}
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3 p-3 sm:flex-nowrap">
            {item.image?<div role="img" aria-label={item.name} className={"aspect-square w-20 shrink-0 rounded-app-lg bg-app-surface-muted bg-cover bg-center sm:w-24 "+(unavailable?"grayscale opacity-75":"")} style={{backgroundImage: "url("+JSON.stringify(item.image)+")"}}/>:<span className="grid aspect-square w-20 shrink-0 place-items-center rounded-app-lg bg-app-surface-muted text-app-ink-muted sm:w-24"><Gift aria-hidden="true" className="size-7"/></span>}
            <div className="min-w-0 flex-1">
              <h3 className="break-words font-semibold leading-snug text-app-ink">{item.name}</h3>
              {item.description&&<p className="mt-1 break-words text-xs leading-5 text-app-ink-muted">{item.description}</p>}
              <p className={"mt-1 flex items-center gap-1 text-xs font-medium "+(status==="available"||status==="received"?"text-app-success-ink":status==="mine"?"text-app-brand-ink":"text-app-ink-muted")}>
                {status==="received"?<Check aria-hidden="true" className="size-3.5 shrink-0"/>:status==="reserved"||status==="mine"?<Clock3 aria-hidden="true" className="size-3.5 shrink-0"/>:<Gift aria-hidden="true" className="size-3.5 shrink-0"/>}
                {status==="available"?(available>1?available+" disponíveis":"Disponível para reserva"):status==="mine"?"Reservado por você":status==="received"?"Presente já recebido":"Reservado por outro convidado"}
              </p>
              {!unavailable&&item.url&&<a className="mt-1 inline-block text-xs underline underline-offset-4" href={item.url} target="_blank" rel="noopener noreferrer">Ver na loja</a>}
            </div>
            {!unavailable&&(preview||canReserve)&&<Button type="button" size="sm" variant={status==="mine"?"outline":"default"} disabled={preview||pending} className="min-h-11 w-full sm:w-auto sm:shrink-0" onClick={()=>onChange?.(item)}>{status==="mine"?"Liberar minha reserva":"Reservar presente"}</Button>}
          </div>
        </li>;
      })}
    </ul>
    {physical.length>0&&!visible.length&&<div className="py-4 text-center text-sm text-app-ink-muted"><p>Nenhum presente corresponde ao filtro.</p><Button type="button" variant="ghost" onClick={()=>{setFilter("all");setQuery("");}}>Limpar filtros</Button></div>}
  </div>;
}

export function PreviewGiftList({ items, embedded = false }: { items: DisplayGift[]; embedded?: boolean }) {
  if (!items.length) return <p className="rounded-app-xl border border-dashed border-app-line p-4 text-sm text-app-ink-muted">A lista de presentes aparecerá aqui quando houver itens.</p>;
  return <section className={embedded?"space-y-3":"mb-6 space-y-3 rounded-app-xl border border-app-line bg-app-surface p-4"}>
    {!embedded&&<h2 className="flex items-center gap-2 font-heading text-xl font-semibold"><Gift aria-hidden="true"/> Lista de presentes</h2>}
    <GiftCards items={items} preview/>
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
    <GiftCards items={data.items} canReserve={data.canReserve} pending={pending} onChange={item=>{const actual=data.items.find(gift=>gift.id===item.id);if(actual)void change(actual);}}/>
    {message && <p role="status" className="text-sm">{message}</p>}
  </section>;
}
