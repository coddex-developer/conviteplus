"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PublicationPaywall } from "@/components/billing/publication-paywall";
import TicketLotManagement from "@/components/organizer/ticket-lot-management";
import TicketEventSummary, { type TicketEventSummaryData } from "@/components/guest/ticket-event-summary";
import { checkTicketDraft, TICKET_APPEARANCES, normalizeTicketAppearance, type TicketAppearance } from "@/lib/ticketing/creation-rules";
import TicketPass, { ticketAppearanceLabels } from "@/components/guest/ticket-pass";
import { localDateTimeValue } from "@/lib/event-schedule";
import { parseEventDateTime } from "@/lib/timezone";

type Config = { capacity: number; registrationClosesAt: string; updatedAt: string; organizerDisplayName?: string; publicRules?: string; ticketAppearance?: TicketAppearance; reviewedAt?: string; reviewVersion?: number; enabled: boolean };
type Lot = { _id: string; name: string; capacity: number; priceCents: number; startsAt: string; endsAt: string; entryClosesAt?: string | null; status: string; allocated?: number };
const steps = ["Capacidade", "Ingressos e lotes", "Organizador e regras", "Recebimentos", "Prévia e revisão", "Publicação"];
const field = "mt-1 block w-full rounded-xl border border-app-line bg-app-surface p-3";
const btn = "min-h-11 rounded-xl border border-app-line px-4 py-2 font-semibold disabled:opacity-50";
const primary = btn + " bg-app-brand text-white";
const money = (value: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value / 100);
const date = (value: string) => new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" }).format(new Date(value));
const errors: Record<string, string> = { INVALID_CONFIG: "Configure a capacidade e o prazo de inscrições.", NO_LOTS: "Adicione ao menos um lote.", INVALID_LOT: "Confira os períodos e horários de todos os lotes. Remova lotes vencidos antes de publicar.", CAPACITY_EXCEEDED: "Os lotes excedem a capacidade total.", SELLER_NOT_READY: "Conecte a conta Mercado Pago de teste antes de revisar lotes pagos.", REVIEW_CHANGED: "Os dados mudaram. Atualize a página e revise novamente.", RSVP_CONFLICT: "O evento possui confirmações tradicionais e não pode ser convertido.", INVALID_REVIEW: "Preencha o nome do organizador, as regras e o aceite." };
export default function TicketCreationStudio({ eventId, event, published, paidReady, feeBps, activationEnabled }: { eventId: string; event: TicketEventSummaryData; published: boolean; paidReady: boolean; feeBps: number | null; activationEnabled: boolean }) {
  const router = useRouter();
  const base = "/api/organizador/eventos/" + encodeURIComponent(eventId);
  const [step, setStep] = useState(0), [config, setConfig] = useState<Config | null>(null), [lots, setLots] = useState<Lot[]>([]);
  const [capacity, setCapacity] = useState("100"), [deadline, setDeadline] = useState("");
  const [organizer, setOrganizer] = useState(""), [rules, setRules] = useState("");
  const [appearance, setAppearance] = useState<TicketAppearance>("classic");
  const [accepted, setAccepted] = useState(false), [ready, setReady] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [paywall, setPaywall] = useState(false);
  const lock = useRef(false);
  async function read() {
    const [a,b] = await Promise.all([fetch(base + "/tickets", { cache: "no-store" }), fetch(base + "/ticket-lots", { cache: "no-store" })]);
    if (!a.ok || !b.ok) throw new Error("Não foi possível carregar os dados. Atualize a página.");
    const data = await a.json(), rows = await b.json();
    return { config: data.config as Config | null, lots: rows.lots as Lot[] };
  }
  useEffect(() => {
    let active = true;
    void Promise.all([fetch(base + "/tickets", { cache: "no-store" }), fetch(base + "/ticket-lots", { cache: "no-store" })]).then(async ([a,b]) => {
      if (!a.ok || !b.ok) throw new Error("Não foi possível recuperar o rascunho.");
      const data = await a.json(), rows = await b.json();
      if (!active) return;
      const saved = data.config as Config | null;
      setConfig(saved); setLots(rows.lots);
      if (saved) { setCapacity(String(saved.capacity)); setDeadline(localDateTimeValue(saved.registrationClosesAt)); setOrganizer(saved.organizerDisplayName ?? ""); setRules(saved.publicRules ?? ""); setAppearance(normalizeTicketAppearance(saved.ticketAppearance)); if (saved.reviewedAt && saved.reviewVersion === 1) setStep(5); }
      setReady(true);
    }).catch(() => { if (active) setMessage("Não foi possível recuperar o rascunho. Atualize a página."); });
    return () => { active = false; };
  }, [base]);
  const paid = lots.some(lot => lot.status !== "closed" && lot.priceCents > 0);
  const seats = lots.filter(lot => lot.status !== "closed").reduce((sum, lot) => sum + lot.capacity, 0);
  const reviewed = Boolean(config?.reviewedAt && config.reviewVersion === 1);
  async function advance() {
    if (lock.current || !ready) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      if (step === 0) {
        const end = parseEventDateTime(deadline.slice(0,10),deadline.slice(11,16));
        if (!end || !Number.isSafeInteger(Number(capacity)) || Number(capacity) < 1 || Number(capacity) > 100000) throw new Error(errors.INVALID_CONFIG);
        const response = await fetch(base + "/tickets", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ capacity: Number(capacity), registrationClosesAt: end.toISOString() }), cache: "no-store" });
        if (!response.ok) throw new Error("Capacidade ou prazo incompatível com os lotes existentes ou com o plano.");
      }
      const latest = await read();
      setConfig(latest.config); setLots(latest.lots);
      if (step === 1) {
        const issue = latest.config ? checkTicketDraft(latest.config.capacity, latest.config.registrationClosesAt, latest.lots) : "INVALID_CONFIG";
        if (issue) throw new Error(errors[issue] ?? issue);
      }
      if (step === 2 && (organizer.trim().length < 2 || rules.trim().length < 10)) throw new Error(errors.INVALID_REVIEW);
      if (step === 3 && latest.lots.some(lot => lot.status !== "closed" && lot.priceCents > 0) && !paidReady) throw new Error(errors.SELLER_NOT_READY);
      if (step === 4) {
        if (!accepted || !latest.config) throw new Error(errors.INVALID_REVIEW);
        if (config?.updatedAt !== latest.config.updatedAt) { setAccepted(false); throw new Error(errors.REVIEW_CHANGED); }
        const response = await fetch(base + "/ticket-review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accepted: true, version: 1, organizerDisplayName: organizer, publicRules: rules, ticketAppearance: appearance, configUpdatedAt: latest.config.updatedAt }), cache: "no-store" });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(errors[result.code] ?? "Não foi possível concluir a revisão.");
        const saved = await read(); setConfig(saved.config); setLots(saved.lots);
      }
      if (step < 5) { setStep(step + 1); setAccepted(false); }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Operação indisponível."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function enable() {
    if (lock.current || !activationEnabled || !reviewed || !published) return;
    lock.current = true; setBusy(true); setMessage("");
    try {
      const response = await fetch(base + "/tickets", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "enable" }), cache: "no-store" });
      if (!response.ok) throw new Error("Não foi possível abrir as inscrições. Confira a revisão, o plano e a conexão de recebimentos.");
      router.refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Operação indisponível."); }
    finally { lock.current = false; setBusy(false); }
  }
  return <section className="space-y-5">
    <p className="text-xs font-semibold uppercase tracking-wider text-app-brand-ink">Estúdio de ingressos · fase 2 de 2</p>
    <ol aria-label="Etapas de configuração de ingressos" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{steps.map((label,i) => <li key={label} aria-current={i===step ? "step" : undefined} className={btn + " text-sm " + (i===step ? "border-app-brand bg-app-brand-soft" : "")}>{i+1}. {label}</li>)}</ol>
    <div className="space-y-4 rounded-2xl border border-app-line bg-app-surface p-4 sm:p-6"><p className="text-sm text-app-ink-muted">Etapa {step+1} de {steps.length}</p><h2 className="font-heading text-2xl font-bold">{steps[step]}</h2>
    {step===0 && <><p>Determine o limite físico total, incluindo ingressos gratuitos e pagos. O direito de publicação deve suportar essa capacidade.</p><label>Capacidade total<input className={field} type="number" min="1" max="100000" value={capacity} onChange={e=>setCapacity(e.target.value)} /></label><label>Encerramento geral das inscrições · Brasília<input className={field} type="datetime-local" value={deadline} onChange={e=>setDeadline(e.target.value)} /></label><p className="text-sm">Os lotes não podem ultrapassar a capacidade total nem o prazo acima.</p></>}
    {step===1 && <><p>Crie ingressos gratuitos, pagos e cortesias. Cada lote tem estoque próprio, janela de venda e limite opcional de entrada. Uma inscrição por conta neste MVP.</p><TicketLotManagement eventId={eventId} /><p className="text-xs text-app-ink-muted">Clique em Continuar após salvar todos os lotes. Lotes não salvos não serão incluídos.</p></>}
    {step===2 && <><p>Identifique o responsável pela organização e descreva as condições de entrada, cancelamento e atendimento. Não inclua documentos, senhas ou dados bancários. As regras não podem restringir direitos legais dos compradores.</p><label>Nome público do organizador<input className={field} maxLength={100} value={organizer} onChange={e=>setOrganizer(e.target.value)} /></label><label>Informações e regras do evento<textarea className={field} rows={6} maxLength={2000} value={rules} onChange={e=>setRules(e.target.value)} placeholder="Ex.: horário de abertura, classificação, acessibilidade, contato de suporte, regras de cancelamento." /></label><p className="text-sm text-app-ink-muted">Apenas o nome público e as regras serão exibidos. Link não listado; não aparece em uma vitrine pública.</p></>}
    {step===3 && <><p>{paid ? "Este evento tem lotes pagos. A conexão individual do vendedor é obrigatória." : "Evento gratuito: não é necessário conectar um vendedor para emitir ingressos."}</p><p className="font-semibold">{paidReady ? "Mercado Pago de teste conectado" : "Recebimentos de teste indisponíveis ou não conectados"}</p>{paid && feeBps !== null && <p>Comissão configurada de teste: {feeBps / 100}%. Taxas do provedor e liquidação não são garantidas por esta estimativa.</p>}<p className="text-sm">A publicação por plano/créditos e a comissão das vendas são operações separadas. Não há cobrança real de ingressos nesta versão.</p>{paid && <Link className="underline" target="_blank" rel="noopener noreferrer" href="/organizador/ingressos/recebimentos">Conectar ou revisar recebimentos em outra aba</Link>}<p className="text-xs">Após conectar, salve o rascunho e atualize esta página para verificar o estado.</p></>}
    {step===4 && <><fieldset className="space-y-3"><legend className="font-semibold">Modelo do ingresso digital</legend><div className="grid gap-3 md:grid-cols-3">{TICKET_APPEARANCES.map(style=><label key={style} className="min-w-0 cursor-pointer space-y-2 rounded-xl border border-app-line p-2"><span className="flex items-center gap-2"><input type="radio" name="ticketAppearance" checked={appearance===style} onChange={()=>{setAppearance(style);setAccepted(false);}} />{ticketAppearanceLabels[style]}</span><TicketPass appearance={style} title={event.eventName} subtitle="Prévia do ingresso" status="Demonstração"><p className="text-sm">Código de entrada disponível após emissão.</p></TicketPass></label>)}</div></fieldset><TicketEventSummary preview event={{ ...event, organizerDisplayName: organizer, publicRules: rules }} /><div className="space-y-2"><h3 className="font-semibold">Ingressos · {seats}/{config?.capacity ?? 0} vagas configuradas</h3>{lots.filter(lot=>lot.status!=="closed").map(lot=><article key={lot._id} className="rounded-xl border border-app-line p-3"><div className="flex justify-between gap-2"><strong>{lot.name}</strong><strong>{lot.priceCents ? money(lot.priceCents) + " · teste" : "Gratuito"}</strong></div><p className="text-sm">{lot.capacity} vagas · {date(lot.startsAt)} a {date(lot.endsAt)}</p>{lot.entryClosesAt && <p className="text-sm">Entrada até {date(lot.entryClosesAt)}</p>}</article>)}</div><p className="text-sm">Prévia sem QR Code real, pagamento ou reserva. A página pública mostra somente lotes disponíveis no horário da compra.</p><label className="flex items-start gap-3 rounded-xl border border-app-line p-3"><input type="checkbox" checked={accepted} onChange={e=>setAccepted(e.target.checked)} /><span>Confirmo que revisei as informações, capacidade, preços e horários, que posso organizar este evento e que devo respeitar os direitos do consumidor. Sei que as vendas pagas são apenas de teste e que a revisão não abre inscrições.</span></label></>}
    {step===5 && <><p>{reviewed ? "Revisão registrada no servidor." : "A revisão está incompleta. Volte à etapa anterior."}</p><p>{published ? "Evento publicado. Abra as inscrições explicitamente após verificar a configuração." : "Use o plano ou créditos de publicação existentes. Nenhum ingresso é vendido nesta etapa."}</p>{!activationEnabled && <p className="rounded-xl border border-app-line p-3">A abertura de inscrições está bloqueada pela configuração de segurança do ambiente.</p>}{!published ? <button type="button" className={primary} disabled={!reviewed || busy} onClick={()=>setPaywall(true)}>Publicar com plano ou créditos</button> : <button type="button" className={primary} disabled={!reviewed || !activationEnabled || busy} onClick={()=>{if(window.confirm("Abrir inscrições para o evento revisado? Lotes pagos somente em teste.")) void enable();}}>Abrir inscrições</button>}<PublicationPaywall eventId={eventId} open={paywall} onOpenChange={setPaywall} /></>}
    {message && <p role="alert" className="text-sm text-app-danger-ink">{message}</p>}
    <div className="flex flex-wrap justify-between gap-2 border-t border-app-line pt-4"><button type="button" className={btn} disabled={step===0 || busy} onClick={()=>{setStep(step-1);setMessage("");setAccepted(false);}}>Voltar</button><Link href="/organizador/eventos" className={btn}>Sair para meus eventos</Link>{step<5 && <button type="button" className={primary} disabled={!ready || busy || (step===4 && !accepted)} onClick={()=>void advance()}>{busy ? "Salvando..." : step===4 ? "Confirmar revisão" : "Continuar"}</button>}</div>
    <p className="text-xs text-app-ink-muted">Capacidade e lotes são salvos ao concluir as respectivas etapas. Nome, regras e modelo do ingresso são salvos na confirmação da revisão.</p>
    </div></section>;
}
