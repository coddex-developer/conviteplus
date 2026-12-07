"use client";
import { useEffect, useState } from "react";
import { parseBrlCents } from "@/lib/ticketing/lot-rules";
import {localDateTimeValue} from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";
const iso = (value: string) => { const result = parseEventDateTime(value.slice(0, 10), value.slice(11, 16)); if (!result) throw new Error("Horário inválido."); return result.toISOString(); };
type Lot = { _id: string; name: string; priceCents: number; capacity: number;maxPerBuyer?:number; startsAt: string; endsAt: string; entryClosesAt?: string | null; status: "draft" | "active" | "closed"; allocated?: number; predecessorLotId?: string|null };
const money = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });
const field = "block w-full rounded-lg border border-app-line bg-app-surface p-2";
const button = "min-h-11 rounded-xl border border-app-line px-3 py-2 text-sm font-semibold disabled:opacity-50";
export default function TicketLotManagement({ eventId }: { eventId: string }) {
  const [lots, setLots] = useState<Lot[]>([]);
  const [showForm,setShowForm] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [name, setName] = useState("");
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
  useEffect(() => { let active = true; void fetch(url, { cache: "no-store" }).then(async response => { if (!response.ok) throw new Error(); const data = await response.json(); if (active) { setLots(data.lots); setLoaded(true); } }).catch(() => { if (active) setMessage("Não foi possível carregar os lotes."); }); return () => { active = false; }; }, [url]);
  async function load() {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Não foi possível consultar os lotes.");
    const data = await response.json();
    setLots(data.lots); setLoaded(true);
  }
  function fill(lot:Lot,edit:boolean){setEditId(edit?lot._id:"");setName(edit?lot.name:(lot.name+" - cópia").slice(0,80));setPrice((lot.priceCents/100).toFixed(2).replace(".",","));setKind(lot.priceCents?"paid":lot.entryClosesAt?"courtesy":"free");setCapacity(String(lot.capacity));setMaxPerBuyer(String(lot.maxPerBuyer??10));setStart(localDateTimeValue(lot.startsAt));setEnd(localDateTimeValue(lot.endsAt));setEntryEnd(lot.entryClosesAt?localDateTimeValue(lot.entryClosesAt):"");setPredecessor(lot.predecessorLotId??"");setShowForm(true);}
  async function run(action: "load" | "create" | "delete" | "close", id?: string) {
    setBusy(true); setMessage("");
    try {
      if (action !== "load") {
        const priceCents = kind === "paid" ? parseBrlCents(price) : 0;
        if (action === "create" && (priceCents === null || (kind === "paid" && priceCents === 0))) throw new Error("Informe um valor válido em reais.");
        const body = action === "create" ? { ...(editId?{id:editId,action:"edit"}:{}), name, priceCents, capacity: Number(capacity),maxPerBuyer:Number(maxPerBuyer), startsAt: iso(start), endsAt: iso(end), entryClosesAt: entryEnd ? iso(entryEnd) : null, predecessorLotId:predecessor||null } : { id,...(action==="close"?{action:"close"}:{}) };
        const response = await fetch(url, { method: action==="close"||action==="create"&&editId?"PATCH":action==="create"?"POST":"DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
        if (!response.ok) throw new Error("Confira a capacidade configurada, os prazos e as vagas disponíveis.");
        if (action === "create") { setName("");setEditId(""); setShowForm(false); }
        setDeleteId("");
      }
      await load();
      setMessage(action === "create" ? "Lote salvo." : action === "delete" ? "Lote removido." : "Consulta concluída.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Operação indisponível."); }
    finally { setBusy(false); }
  }
  return <section className="space-y-4 rounded-2xl border border-app-line bg-app-surface p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-heading text-lg font-semibold">Ingressos e cortesias</h2><button type="button" className={button} onClick={()=>{setEditId("");setShowForm(v=>!v);}}>{showForm?"Cancelar":"+ Adicionar ingresso"}</button></div>
    <p className="text-sm text-app-ink-muted">Configure lotes gratuitos ou pagos, inclusive cortesias com horário de encerramento. Salve primeiro a capacidade do evento acima. Lotes gratuitos podem ser ativados após publicação; os pagos exigem a conexão com o Mercado Pago. Horários de Brasília.</p>
    {showForm&&<form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); void run("create"); }}>
      <label className="sm:col-span-2">Nome do lote<input required minLength={2} maxLength={80} className={field} value={name} onChange={e => setName(e.target.value)} placeholder="Ex.: Cortesia até 00h" /></label>
      <label>Tipo de ingresso<select className={field} value={kind} onChange={e=>setKind(e.target.value as "free" | "paid" | "courtesy")}><option value="free">Gratuito</option><option value="paid">Pago</option><option value="courtesy">Cortesia com horário limite</option></select></label>
      {kind === "paid" && <label>Preço unitário em reais<input required inputMode="decimal" className={field} value={price} onChange={e => setPrice(e.target.value)} /></label>}
      <label>Quantidade de vagas<input type="number" required min={1} max={100000} className={field} value={capacity} onChange={e => setCapacity(e.target.value)} /></label>
      <label>Máximo por comprador<input type="number" min={1} max={10} required value={maxPerBuyer} onChange={e=>setMaxPerBuyer(e.target.value)} className={field}/></label><label>Início<input required type="datetime-local" className={field} value={start} onChange={e => setStart(e.target.value)} /></label>
      <label>Encerramento das inscrições<input required type="datetime-local" className={field} value={end} onChange={e => setEnd(e.target.value)} /></label>
      <label className="sm:col-span-2">Limite de entrada {kind === "courtesy" ? "(obrigatório)" : "(opcional)"}<input required={kind === "courtesy"} type="datetime-local" className={field} value={entryEnd} onChange={e => setEntryEnd(e.target.value)} /><small>Ex.: cortesia válida para entrar até 00h. Após esse horário o check-in será recusado.</small></label>
      <label className="sm:col-span-2">Virada de lote<select disabled={Boolean(editId)} className={field} value={predecessor} onChange={e=>setPredecessor(e.target.value)}><option value="">Independente · segue apenas os horários</option>{lots.map(lot=><option key={lot._id} value={lot._id}>Após esgotar ou encerrar: {lot.name}</option>)}</select><small>O lote continua sujeito ao próprio período de vendas. Se houver vaga devolvida antes do término do anterior, ele volta a ter prioridade.</small></label>
      <button className={button} disabled={busy}>Salvar lote</button>
      <button type="button" className={button} disabled={busy} onClick={() => void run("load")}>Consultar lotes</button>
    </form>}
    {loaded && (lots.length ? <ul className="divide-y divide-app-line">{lots.map(lot => <li key={lot._id} className="space-y-2 py-3">
      <p className="font-semibold">{lot.name} · {lot.priceCents ? money.format(lot.priceCents / 100) : "Gratuito"}</p>
      <p className="text-sm text-app-ink-muted">{lot.capacity} vagas · {date.format(new Date(lot.startsAt))} a {date.format(new Date(lot.endsAt))} · {lot.status === "active" ? "Ativo" : lot.status === "closed" ? "Encerrado" : "Rascunho"} · {lot.allocated ?? 0} ocupadas</p>{lot.predecessorLotId&&<p className="text-sm">Após: {lots.find(row=>row._id===lot.predecessorLotId)?.name??"Lote anterior"}</p>}{lot.entryClosesAt && <p className="text-sm">Entrada até {date.format(new Date(lot.entryClosesAt))}</p>}
      <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={button} onClick={()=>fill(lot,false)}>Duplicar</button>{lot.status==="draft"&&!(lot.allocated??0)&&<button type="button" disabled={busy} className={button} onClick={()=>fill(lot,true)}>Editar</button>}{lot.status==="active"&&<button type="button" disabled={busy} className={button} onClick={()=>{if(window.confirm("Encerrar novas vendas deste lote? Ingressos emitidos continuam válidos."))void run("close",lot._id);}}>Encerrar lote</button>}</div>
      {deleteId === lot._id ? <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={button} onClick={() => void run("delete", lot._id)}>Confirmar remoção</button><button type="button" className={button} onClick={() => setDeleteId("")}>Manter lote</button></div> : lot.status === "draft" ? <button type="button" disabled={busy} className={button + " text-app-danger-ink"} onClick={() => setDeleteId(lot._id)}>Remover lote</button> : null}
    </li>)}</ul> : <p className="text-sm">Nenhum lote configurado.</p>)}
    <p role="status" className="text-sm text-app-ink-muted">{message}</p>
  </section>;
}
