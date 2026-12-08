"use client";
import { ControlButton, ControlInput, ControlSelect } from "@/components/ui/controls";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import { RichTextEditor } from "@/components/ui/rich-text/rich-text-editor";
import { validateRichDocument,type RichDocument } from "@/lib/rich-text/document";
import { SchedulePicker } from "@/components/ui/schedule-picker";

import { useEffect, useRef, useState } from "react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { parseBrlCents } from "@/lib/ticketing/lot-rules";
import {localDateTimeValue} from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";
const iso = (value: string) => { if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))throw new Error("Selecione a data e informe o horário."); const result = parseEventDateTime(value.slice(0, 10), value.slice(11, 16)); if (!result) throw new Error("Horário inválido."); return result.toISOString(); };
export type TicketLotRow = { _id: string; name: string; description?:string; descriptionRich?:unknown; priceCents: number; capacity: number;maxPerBuyer?:number; startsAt: string; endsAt: string; entryClosesAt?: string | null; status: "draft" | "active" | "closed"; allocated?: number; predecessorLotId?: string|null };
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const field = "block h-11 min-w-0 w-full rounded-xl border border-app-line-strong bg-app-surface px-3 text-sm text-app-ink outline-none focus:border-app-brand focus:ring-2 focus:ring-app-brand/20 disabled:opacity-60";
const button = "min-h-11 rounded-xl border border-app-line px-3 py-2 text-sm font-semibold disabled:opacity-50";
export default function TicketLotManagement({ eventId, eventCapacity, registrationClosesAt, published=false, initialLots, onLotsChange, onBusyChange }: { eventId: string; eventCapacity?: number; registrationClosesAt?: string; published?: boolean; initialLots?: TicketLotRow[]; onLotsChange?: (lots: TicketLotRow[])=>void; onBusyChange?: (busy: boolean) => void }) {
 const {confirmAction,confirmationDialog}=useConfirmAction();
  const lock=useRef(false);
  const [formError,setFormError]=useState("");
  const [lots, setLots] = useState<TicketLotRow[]>(initialLots??[]);
  const [showForm,setShowForm] = useState(false);
  const [loaded, setLoaded] = useState(initialLots!==undefined);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
  const [description,setDescription]=useState("");
  const [descriptionRich,setDescriptionRich]=useState<RichDocument|undefined>();
  const [price, setPrice] = useState("0,00");
  const [kind, setKind] = useState<"free" | "paid" | "courtesy">("free");
  const [editId,setEditId]=useState("");
  const [maxPerBuyer,setMaxPerBuyer]=useState("10");
  const [capacity, setCapacity] = useState("10");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [entryEnd, setEntryEnd] = useState("");
  const [deleteId, setDeleteId] = useState("");
  const [predecessor,setPredecessor]=useState("");
  const url = "/api/organizador/eventos/" + encodeURIComponent(eventId) + "/ticket-lots";
  useEffect(() => { if(initialLots!==undefined)return;let active = true; void fetch(url, { cache: "no-store" }).then(async response => { if (!response.ok) throw new Error(); const data = await response.json(); if (active) { setLots(data.lots); setLoaded(true); } }).catch(() => { if (active) setMessage("Não foi possível carregar os lotes."); }); return () => { active = false; }; }, [url,initialLots]);
  function createNew(){setEditId("");setName("");setDescription("");setDescriptionRich(undefined);setKind("free");setPrice("0,00");setCapacity(String(Math.max(1,Math.min(10,eventCapacity===undefined?10:eventCapacity-lots.reduce((total,lot)=>total+lot.capacity,0)))));setMaxPerBuyer("10");setStart(localDateTimeValue(new Date().toISOString()));setEnd(registrationClosesAt?localDateTimeValue(registrationClosesAt):"");setEntryEnd("");setPredecessor("");setFormError("");setShowForm(true);}
  async function load() {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível consultar os lotes.");
    const data = await response.json();
    setLots(data.lots);onLotsChange?.(data.lots); setLoaded(true);
  }
  function fill(lot:TicketLotRow,edit:boolean){setFormError("");setEditId(edit?lot._id:"");setDescription(lot.description??"");setDescriptionRich(validateRichDocument(lot.descriptionRich)??undefined);setName(edit?lot.name:(lot.name+" - cópia").slice(0,80));setPrice((lot.priceCents/100).toFixed(2).replace(".",","));setKind(lot.priceCents?"paid":lot.entryClosesAt?"courtesy":"free");setCapacity(String(lot.capacity));setMaxPerBuyer(String(lot.maxPerBuyer??10));setStart(localDateTimeValue(lot.startsAt));setEnd(localDateTimeValue(lot.endsAt));setEntryEnd(lot.entryClosesAt?localDateTimeValue(lot.entryClosesAt):"");setPredecessor(lot.predecessorLotId??"");setShowForm(true);}
  async function run(action: "load" | "create" | "delete" | "close", id?: string) {
    if(lock.current)return;lock.current=true;setBusy(true);onBusyChange?.(true); setMessage("");setFormError("");
    try {
      if (action !== "load") {
        const priceCents = kind === "paid" ? parseBrlCents(price) : 0;
        if (action === "create" && (priceCents === null || (kind === "paid" && priceCents === 0))) throw new Error("Informe um valor válido em reais.");
        if(action==="create"){if(name.trim().length<2)throw Error("Informe um nome com pelo menos dois caracteres.");if(iso(start)>=iso(end))throw Error("O encerramento deve ser depois do início.");if(registrationClosesAt&&iso(end)>new Date(registrationClosesAt).toISOString())throw Error("O lote não pode terminar após o encerramento geral das vendas.");if(entryEnd&&iso(entryEnd)<iso(end))throw Error("O limite de entrada deve ser igual ou posterior ao encerramento do lote.");if(eventCapacity!==undefined&&lots.filter(l=>l._id!==editId).reduce((total,l)=>total+l.capacity,0)+Number(capacity)>eventCapacity)throw Error("A quantidade ultrapassa a capacidade restante do evento.");}
        const body = action === "create" ? { ...(editId?{id:editId,action:"edit"}:{}), name, description,...(descriptionRich?{descriptionRich}:{}), priceCents, capacity: Number(capacity),maxPerBuyer:Number(maxPerBuyer), startsAt: iso(start), endsAt: iso(end), entryClosesAt: entryEnd ? iso(entryEnd) : null, predecessorLotId:predecessor||null } : { id,...(action==="close"?{action:"close"}:{}) };
        const response = await fetch(url, { method: action==="close"||action==="create"&&editId?"PATCH":action==="create"?"POST":"DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
        if (!response.ok) throw new Error(action==="delete"?"Não foi possível remover. Verifique se o lote possui reservas, dependências ou vendas.":action==="close"?"Não foi possível encerrar o lote.": "Confira a capacidade, os prazos e as regras do lote. Lotes publicados não podem ter suas condições alteradas.");
        if (action === "create") { setName("");setEditId(""); setShowForm(false); }
        setDeleteId("");
      }
      await load();
      setMessage(action === "create" ? "Lote salvo." : action === "delete" ? "Lote removido." : "Consulta concluída.");
    } catch (error) { const detail=error instanceof Error ? error.message : "Operação indisponível.";setMessage(detail);if(action==="create")setFormError(detail); }
    finally { lock.current=false;setBusy(false);onBusyChange?.(false); }
  }
  const total=lots.reduce((sum,l)=>sum+l.capacity,0), revenue=lots.filter(l=>l.status!=="closed").reduce((sum,l)=>sum+l.capacity*l.priceCents,0);
  return <section className="space-y-4">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      <div className="rounded-2xl border border-app-line bg-app-surface p-3"><p className="text-xs text-app-ink-muted">Lotes cadastrados</p><p className="text-xl font-bold">{lots.length}</p></div>
      <div className="rounded-2xl border border-app-line bg-app-surface p-3"><p className="text-xs text-app-ink-muted">Vagas configuradas</p><p className="text-xl font-bold">{total}{eventCapacity!==undefined?" / "+eventCapacity:""}</p></div>
      <div className="col-span-2 rounded-2xl border border-app-line bg-app-surface p-3 sm:col-span-1"><p className="text-xs text-app-ink-muted">Receita bruta potencial</p><p className="text-xl font-bold">{money.format(revenue/100)}</p></div>
    </div>
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-heading text-lg font-semibold">Seus lotes</h2><p className="text-sm text-app-ink-muted">Gerencie preços, cortesias e períodos de venda.</p></div><ControlButton type="button" disabled={!loaded||busy||lots.length>=100||(eventCapacity!==undefined&&total>=eventCapacity)} className={button+" bg-app-brand text-app-brand-fg"} onClick={createNew}>+ Novo lote</ControlButton></div>
    {eventCapacity!==undefined&&total>=eventCapacity&&<p className="text-sm text-app-ink-muted">Capacidade total distribuída. Edite um lote ou aumente a capacidade para criar outro.</p>}
    {!loaded&&<div className="rounded-xl border border-app-line p-4"><p className="text-sm">Carregando os lotes ou consulta indisponível.</p><ControlButton type="button" disabled={busy} className={button} onClick={()=>void run("load")}>Tentar novamente</ControlButton></div>}
    {loaded&&(lots.length?<ul className="space-y-3">{lots.map((lot,index)=>{const editable=!published&&lot.status==="draft"&&!(lot.allocated??0),dependent=lots.some(l=>l.predecessorLotId===lot._id);return <li key={lot._id} className="space-y-3 rounded-2xl border border-app-line bg-app-surface p-4 shadow-sm">
      <div className="flex items-start gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-app-brand-soft font-bold text-app-brand-ink">{String(index+1).padStart(2,"0")}</span><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{lot.name}</h3><p className="text-xs text-app-ink-muted">{lot.priceCents?"Pago":lot.entryClosesAt?"Cortesia":"Gratuito"} · {lot.status==="active"?"Ativo":lot.status==="closed"?"Encerrado":"Rascunho"}</p></div><strong className="shrink-0 text-base">{lot.priceCents?money.format(lot.priceCents/100):"Grátis"}</strong></div>
      <div className="grid grid-cols-2 gap-3 rounded-xl bg-app-surface-muted p-3 text-sm"><div><p className="text-xs text-app-ink-muted">Quantidade</p><strong>{lot.capacity} vagas</strong></div><div><p className="text-xs text-app-ink-muted">Ocupadas / reservadas</p><strong>{lot.allocated??0}</strong></div><div><p className="text-xs text-app-ink-muted">Início</p>{date.format(new Date(lot.startsAt))}</div><div><p className="text-xs text-app-ink-muted">Encerramento</p>{date.format(new Date(lot.endsAt))}</div></div>
      {lot.predecessorLotId&&<p className="text-sm">Liberação após: <strong>{lots.find(row=>row._id===lot.predecessorLotId)?.name??"Lote anterior"}</strong></p>}{lot.entryClosesAt&&<p className="text-sm">Entrada até {date.format(new Date(lot.entryClosesAt))}</p>}
      <div className="flex flex-wrap gap-2 border-t border-app-line pt-3">{editable&&<ControlButton type="button" disabled={busy} className={button} onClick={()=>fill(lot,true)}>Editar</ControlButton>}<ControlButton type="button" disabled={busy||lots.length>=100||(eventCapacity!==undefined&&total>=eventCapacity)} className={button} onClick={()=>fill(lot,false)}>Duplicar</ControlButton>{lot.status==="active"&&<ControlButton type="button" disabled={busy} className={button} onClick={async()=>{if(await confirmAction("Encerrar novas vendas deste lote? Ingressos emitidos continuam válidos.",{title:"Encerrar vendas do lote?",confirmLabel:"Encerrar lote"}))void run("close",lot._id);}}>Encerrar vendas</ControlButton>}{editable&&!dependent&&<ControlButton type="button" disabled={busy} className={button+" text-app-danger-ink"} onClick={()=>setDeleteId(lot._id)}>Excluir</ControlButton>}</div>
      {dependent&&editable&&<p className="text-xs text-app-ink-muted">Este lote possui um sucessor e não pode ser excluído enquanto houver dependência.</p>}
      {deleteId===lot._id&&<div className="space-y-2 rounded-xl border border-app-line p-3"><p className="text-sm">Excluir o lote {lot.name}? Esta ação não pode ser desfeita.</p><div className="flex flex-wrap gap-2"><ControlButton type="button" disabled={busy} className={button+" text-app-danger-ink"} onClick={()=>void run("delete",lot._id)}>Confirmar exclusão</ControlButton><ControlButton type="button" disabled={busy} className={button} onClick={()=>setDeleteId("")}>Cancelar</ControlButton></div></div>}
    </li>;})}</ul>:<div className="rounded-2xl border border-dashed border-app-line p-6 text-center"><h3 className="font-semibold">Nenhum lote criado</h3><p className="mt-1 text-sm text-app-ink-muted">Comece criando seu primeiro lote de ingressos.</p></div>)}
    <Dialog open={showForm} onOpenChange={next=>{if(!busy)setShowForm(next);}}><DialogContent className="studio-lot-dialog" showCloseButton={false}>
      <form className="ticket-lot-form" onSubmit={e=>{e.preventDefault();void run("create");}}>
        <div className="ticket-lot-header"><div><span className="text-xs font-semibold uppercase tracking-wider text-app-brand-ink">Ingressos · Lotes</span><DialogTitle className="mt-1 text-xl">{editId?"Editar lote":"Criar novo lote"}</DialogTitle><DialogDescription>Preencha as condições de venda. Horários de Brasília.</DialogDescription></div><ControlButton type="button" aria-label="Fechar formulário" disabled={busy} className="grid size-11 shrink-0 place-items-center rounded-xl border border-app-line text-xl" onClick={()=>setShowForm(false)}>×</ControlButton></div>
        <fieldset disabled={busy} className="ticket-lot-fields">
      <label className="sm:col-span-2">Nome do lote<ControlInput required minLength={2} maxLength={80} className={field} value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Cortesia até 00h" /></label>
      <div className="sm:col-span-2"><RichTextEditor actionTarget="#ticket-purchase" id="lot-description" label="Descrição e condições do ingresso (opcional)" value={descriptionRich} fallback={description} disabled={busy} onChange={(doc,text)=>{setDescriptionRich(doc);setDescription(text.slice(0,10000));}}/></div>
      <label className={kind==="paid"?"":"sm:col-span-2"}>Tipo de ingresso<ControlSelect className={field} value={kind} onChange={e=>setKind(e.target.value as "free" | "paid" | "courtesy")}><option value="free">Gratuito</option><option value="paid">Pago</option><option value="courtesy">Cortesia com horário limite</option></ControlSelect></label>
      {kind === "paid" && <label>Preço unitário em reais<ControlInput required inputMode="decimal" className={field} value={price} onChange={e => setPrice(e.target.value)} /></label>}
      <label>Quantidade de vagas<ControlInput type="number" required min={1} max={100000} className={field} value={capacity} onChange={e => setCapacity(e.target.value)} /></label>
      <label>Máximo por comprador<ControlInput type="number" min={1} max={10} required value={maxPerBuyer} onChange={e=>setMaxPerBuyer(e.target.value)} className={field}/></label><div className="ticket-lot-section sm:col-span-2"><h3 className="font-semibold">Período de vendas</h3><p className="text-xs text-app-ink-muted">Datas e horários de Brasília.</p><label htmlFor="lot-start">Início das vendas</label><SchedulePicker topLayerCalendar id="lot-start" label="Início das vendas" withTime required disabled={busy} value={start} max={end||undefined} onChange={setStart}/>
      <label htmlFor="lot-end">Encerramento das inscrições</label><SchedulePicker topLayerCalendar id="lot-end" label="Encerramento das inscrições" withTime required disabled={busy} value={end} min={start||undefined} max={registrationClosesAt?localDateTimeValue(registrationClosesAt):undefined} onChange={setEnd}/></div>
      <div className="ticket-lot-section sm:col-span-2"><h3 className="font-semibold">Regras de acesso</h3><label htmlFor="lot-entry">Limite de entrada {kind === "courtesy" ? "(obrigatório)" : "(opcional)"}</label><SchedulePicker topLayerCalendar id="lot-entry" label="Limite de entrada" withTime required={kind==="courtesy"} disabled={busy} value={entryEnd} min={end||undefined} onChange={setEntryEnd}/><small>Ex.: cortesia válida para entrar até 00h. Após esse horário o check-in será recusado.</small></div>
      <label className="sm:col-span-2">Virada de lote<ControlSelect disabled={Boolean(editId)} className={field} value={predecessor} onChange={e=>setPredecessor(e.target.value)}><option value="">Independente · segue apenas os horários</option>{lots.map(lot=><option key={lot._id} value={lot._id}>Após esgotar ou encerrar: {lot.name}</option>)}</ControlSelect><small>O lote continua sujeito ao próprio período de vendas. Se houver vaga devolvida antes do término do anterior, ele volta a ter prioridade.</small></label>
        </fieldset>
        {formError&&<p role="alert" className="rounded-xl border border-app-line p-3 text-sm text-app-danger-ink">{formError}</p>}
        <div className="ticket-lot-footer"><ControlButton type="button" disabled={busy} className={button} onClick={()=>setShowForm(false)}>Cancelar</ControlButton><ControlButton type="submit" disabled={busy} className={button+" bg-app-brand text-app-brand-fg"}>{busy?"Salvando…":editId?"Salvar alterações":"Salvar lote"}</ControlButton></div>
      </form>
    </DialogContent></Dialog>
    <p role="status" className="text-sm text-app-ink-muted">{message}</p>
    {confirmationDialog}
  </section>;
}
