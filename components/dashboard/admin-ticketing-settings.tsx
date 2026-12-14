"use client";
import { AppSurface } from "@/components/ui/app-surfaces";
import { ControlButton } from "@/components/ui/controls";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Ticket, WalletCards, ShieldCheck, Mail, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { ticketActivationBlock, ticketDependencyNote } from "@/features/platform";
import { ticketFlags } from "@/lib/ticketing/settings-fields";
type Settings={flags:Record<string,boolean>;fields:Record<string,string>;secrets:Record<string,boolean>;environment:string;isolated:boolean;encryptionReady:boolean;cronConfigured:boolean;marketplaceReady?:boolean;liveReady?:boolean};
export function AdminTicketingSettings({settings}:{settings:Settings}){
 const router=useRouter();const [busy,setBusy]=useState(false);
 const [flags,setFlags]=useState(settings.flags);
 const [showAdvanced,setShowAdvanced]=useState(false);
 const visibleFlags=ticketFlags.filter(([key])=>showAdvanced||["TICKETING_EXPERIMENTAL","TICKETING_FREE_ENABLED","TICKETING_SALES_PAUSED",settings.environment==="production"?"TICKETING_MARKETPLACE_PRODUCTION_ENABLED":"TICKETING_MARKETPLACE_TEST_ENABLED"].includes(key));
 async function save(values:Record<string,string>){
  setBusy(true);
  try{const response=await fetch("/api/admin/ticketing-settings",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(values)});const result=await response.json().catch(()=>null);if(!response.ok)throw new Error(result?.message??"Não foi possível salvar.");toast.success("Configurações salvas.");router.refresh();return true;}catch(e){toast.error(e instanceof Error?e.message:"Não foi possível salvar.");return false;}finally{setBusy(false);}
 }
 async function credentials(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;const fields=Object.fromEntries(Array.from(new FormData(form).entries()).map(([key,value])=>[key,String(value).trim()]).filter(([key,value])=>value||key==="TICKETING_EMAIL_TEST_RECIPIENTS"));
  if(await save(fields)){for(const el of Array.from(form.querySelectorAll<HTMLInputElement>('input[type="password"]')))el.value="";}
 }
 return <div className="space-y-5">
  <AppSurface as="section" className="space-y-3 p-4 sm:p-5">
   <div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink"><ShieldCheck className="size-5"/></span><div><h2 className="font-heading text-lg font-semibold">Diagnóstico da operação</h2><p className="text-sm text-app-ink-muted">{settings.environment==="production"?"A abertura real exige liberação técnica, credenciais e worker configurado.":"Ambiente de teste; pagamentos reais bloqueados."}</p></div></div>
   <div className="flex flex-wrap gap-2"><Badge tone="info">{settings.environment==="production"?"Produção":"Homologação"}</Badge>{settings.environment==="production"&&<Badge tone={settings.liveReady?"success":"warning"}>{settings.liveReady?"Liberação técnica configurada":"Liberação técnica pendente"}</Badge>}<Badge tone={settings.marketplaceReady?"success":"warning"}>{settings.marketplaceReady?"Marketplace disponível":"Marketplace indisponível"}</Badge><Badge tone={flags.TICKETING_SALES_PAUSED?"warning":"info"}>{flags.TICKETING_SALES_PAUSED?"Vendas pausadas":"Pausa de vendas desativada"}</Badge><Badge tone={settings.isolated?"success":"warning"}>{settings.isolated?"Banco de teste isolado declarado":"Banco isolado pendente"}</Badge><Badge tone={settings.encryptionReady?"success":"warning"}>{settings.encryptionReady?"Criptografia pronta":"Chave de criptografia pendente"}</Badge><Badge tone={settings.cronConfigured?"success":"warning"}>{settings.cronConfigured?"Segredo de filas configurado":"Segredo de filas pendente"}</Badge></div>
   <p className="text-sm text-app-ink-muted">A chave de criptografia, a confirmação de isolamento do banco e o segredo das rotinas continuam nas configurações do servidor.</p>
   <p className="text-xs leading-5 text-app-ink-muted">O diagnóstico indica a configuração local do sistema, não a homologação das credenciais pelo Mercado Pago. Nenhuma venda é aberta automaticamente ao salvar.</p>
  </AppSurface>
  <AppSurface as="section" className="divide-y divide-app-line">
   <header className="flex gap-3 p-4 sm:p-5"><span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink"><Ticket className="size-5"/></span><div><h2 className="font-heading text-lg font-semibold">Funcionalidades</h2><p className="text-sm text-app-ink-muted">Ative apenas os recursos que deseja disponibilizar.</p></div></header>
   {visibleFlags.map(([key,title,description])=>{const block=ticketActivationBlock(key,!flags[key],settings);return <div key={key} className="flex items-center justify-between gap-4 p-4 sm:px-5"><div className="min-w-0"><h3 className="font-medium text-app-ink">{title}</h3><p className="text-xs leading-5 text-app-ink-muted">{description}</p><details id={key+"-dependency"} className="mt-1 text-xs text-app-ink-muted"><summary className="cursor-pointer">Requisitos</summary><p className="mt-1">{ticketDependencyNote(key)}</p></details>{block&&<p id={key+"-blocked"} className="mt-1 text-xs leading-5 text-app-warning-ink">{block}</p>}</div><ControlButton type="button" role="switch" aria-checked={Boolean(flags[key])} aria-label={title} aria-describedby={key+(block?"-blocked":"-dependency")} disabled={busy||Boolean(block)} onClick={async()=>{const next=!flags[key];if(await save({[key]:String(next)}))setFlags(old=>({...old,[key]:next}));}} className={`relative h-8 w-14 shrink-0 rounded-full transition disabled:opacity-50 ${flags[key]?"bg-app-brand":"bg-app-ink/20"}`}><span className={`absolute top-1 size-6 rounded-full bg-white shadow transition-all ${flags[key]?"left-7":"left-1"}`}/></ControlButton></div>;})}
   <div className="p-4"><ControlButton type="button" aria-expanded={showAdvanced} onClick={()=>setShowAdvanced(v=>!v)} className="text-sm font-medium text-app-brand-ink underline">{showAdvanced?"Ocultar opções avançadas":"Mostrar opções avançadas"}</ControlButton></div>
  </AppSurface>
  <AppSurface as="form" onSubmit={credentials} className="space-y-4 p-4 sm:p-5">
    <div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-app-lg bg-app-brand-soft text-app-brand-ink"><WalletCards className="size-5"/></span><div><h2 className="font-heading text-lg font-semibold">Mercado Pago Marketplace</h2><p className="text-sm text-app-ink-muted">Credenciais separadas de planos e créditos. Salvar não equivale a homologar.</p></div></div>
    <details className="rounded-app-lg border border-app-line p-3 text-sm"><summary className="cursor-pointer font-medium">Onde encontrar as credenciais?</summary><div className="mt-3 space-y-2 text-app-ink-muted"><p>Abra suas integrações no Mercado Pago e selecione a aplicação do marketplace. Em credenciais, copie o Client ID e o Client Secret. Use os dados do ambiente correspondente.</p><p>Em Webhooks, configure a URL de notificações e copie a assinatura secreta. A origem HTTPS deve corresponder ao endereço do ConvitePlus neste ambiente.</p><a href="https://www.mercadopago.com.br/developers/panel/app" target="_blank" rel="noopener noreferrer" className="block font-medium text-app-brand-ink underline">Abrir minhas integrações</a><a href="https://www.mercadopago.com.br/developers/pt/docs" target="_blank" rel="noopener noreferrer" className="block font-medium text-app-brand-ink underline">Documentação oficial</a></div></details><div className="grid gap-4 sm:grid-cols-2">
     <Field label="Client ID" htmlFor="mp-client" hint="Identificador da aplicação do marketplace."><Input id="mp-client" name="TICKETING_MP_CLIENT_ID" defaultValue={settings.fields.TICKETING_MP_CLIENT_ID} inputMode="numeric" disabled={busy}/></Field>
     <Field label="Comissão em pontos-base" htmlFor="mp-fee" hint="500 = 5%; 100 = 1%."><Input id="mp-fee" name="TICKETING_MP_FEE_BPS" type="number" min={0} max={10000} step={1} defaultValue={settings.fields.TICKETING_MP_FEE_BPS} disabled={busy}/></Field>
     <Field label="Taxa mínima por ingresso pago (centavos)" htmlFor="mp-minimum"><Input id="mp-minimum" name="TICKETING_MP_MIN_FEE_CENTS" type="number" min={0} max={99999999} defaultValue={settings.fields.TICKETING_MP_MIN_FEE_CENTS||"0"} disabled={busy}/></Field>
     <Field label="Máximo de eventos por organização" htmlFor="ticket-limit"><Input id="ticket-limit" name="TICKETING_MAX_EVENTS_PER_ORGANIZER" type="number" min={1} max={1000} defaultValue={settings.fields.TICKETING_MAX_EVENTS_PER_ORGANIZER||"30"} disabled={busy}/></Field>
     <Field label="Capacidade máxima por evento" htmlFor="ticket-capacity"><Input id="ticket-capacity" name="TICKETING_MAX_CAPACITY" type="number" min={1} max={100000} defaultValue={settings.fields.TICKETING_MAX_CAPACITY||"10000"} disabled={busy}/></Field>
     <Field label="Client Secret" htmlFor="mp-secret" hint={settings.secrets.TICKETING_MP_CLIENT_SECRET?"Configurado; deixe em branco para manter.":"Não configurado."}><Input id="mp-secret" name="TICKETING_MP_CLIENT_SECRET" type="password" minLength={16} maxLength={500} autoComplete="new-password" disabled={busy}/></Field>
     <Field label="Assinatura secreta do webhook" htmlFor="mp-webhook" hint={settings.secrets.TICKETING_MP_WEBHOOK_SECRET?"Configurada; deixe em branco para manter.":"Não configurada."}><Input id="mp-webhook" name="TICKETING_MP_WEBHOOK_SECRET" type="password" minLength={16} maxLength={500} autoComplete="new-password" disabled={busy}/></Field>
    </div>
    <Field label="Origem HTTPS deste ambiente" htmlFor="mp-origin" hint="Endereço público do ConvitePlus, sem caminho adicional."><Input id="mp-origin" name="TICKETING_MP_ORIGIN" type="url" defaultValue={settings.fields.TICKETING_MP_ORIGIN} disabled={busy}/></Field>
    {settings.fields.TICKETING_MP_ORIGIN&&<p className="break-all text-xs text-app-ink-muted">Callback OAuth: {settings.fields.TICKETING_MP_ORIGIN}/api/organizador/ticket-marketplace/callback</p>}
    <div className="border-t border-app-line pt-4"><h3 className="mb-3 flex items-center gap-2 font-heading font-semibold"><Mail className="size-4"/>Notificações de teste</h3><Field label="Destinatários autorizados" htmlFor="ticket-mails" hint="Até cinco e-mails separados por vírgulas."><Input id="ticket-mails" name="TICKETING_EMAIL_TEST_RECIPIENTS" defaultValue={settings.fields.TICKETING_EMAIL_TEST_RECIPIENTS} disabled={busy}/></Field></div>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-app-line pt-4"><p className="flex items-center gap-2 text-xs text-app-ink-muted"><KeyRound className="size-4"/>Segredos nunca são exibidos após salvar.</p><Button type="submit" disabled={busy}>{busy?"Salvando…":"Salvar configurações"}</Button></div>
  </AppSurface>
 </div>;
}
