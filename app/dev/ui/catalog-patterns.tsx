"use client";
import {useState} from "react";
import {AppButton} from "@/components/ui/foundation/app-button";
import {AppDialog} from "@/components/ui/foundation/app-dialog";
import {AppCheckbox,AppSwitch,AppRadioGroup} from "@/components/ui/foundation/choices";
import {AppTabs,ActionDropdown,AppPopover,AppTooltip,Stepper} from "@/components/ui/foundation/navigation";
import {AppCalendar} from "@/components/ui/foundation/calendar";
import {DataTable} from "@/components/ui/foundation/data-table";
import {Avatar,CopyButton,FormSection,InlineMessage,Money,DateTime,Toolbar} from "@/components/ui/foundation/composition";
import {StatusPill} from "@/components/ui/foundation/status-pill";
import styles from "@/components/ui/foundation/foundation.module.css";
const rows=[{id:"1",name:"Casamento de exemplo",status:"published",cents:12500},{id:"2",name:"Aniversário de exemplo",status:"draft",cents:0},{id:"3",name:"Formatura de exemplo",status:"unpublished",cents:5400}];
export function CatalogPatterns(){
 const [choice,setChoice]=useState("online"),[date,setDate]=useState("2030-06-12"),[draftDate,setDraftDate]=useState("2030-06-12"),[note,setNote]=useState("Nenhuma ação selecionada."),[step,setStep]=useState(0);
 return <div className={styles.grid}>
  <section className={styles.panel}><h2>Seleção e preferências</h2><FormSection title="Opções de resposta"><AppCheckbox label="Permitir acompanhantes" defaultChecked/><AppSwitch label="Receber notificações"/><AppRadioGroup label="Tipo de evento" value={choice} onChange={setChoice} options={[{value:"online",label:"Online"},{value:"presencial",label:"Presencial"}]}/></FormSection></section>
  <section className={styles.panel}><h2>Menus e navegação</h2><ActionDropdown label="Mais ações" actions={[{id:"edit",label:"Editar demonstração",onSelect:()=>setNote("Editar selecionado.")},{id:"share",label:"Compartilhar demonstração",onSelect:()=>setNote("Compartilhar selecionado.")}]}/><p aria-live="polite">{note}</p><AppPopover label="Informações adicionais">Conteúdo expansível dentro do mesmo tema.</AppPopover><AppTooltip label="Ajuda sobre publicação" description="Publicar disponibiliza o evento para convidados."/><AppTabs items={[{id:"overview",label:"Visão geral",content:<p>Resumo da demonstração.</p>},{id:"activity",label:"Atividade",content:<p>Histórico da demonstração.</p>}]}/><Stepper steps={["Informações","Configuração","Revisão"]} current={step}/><Toolbar><AppButton variant="secondary" disabled={step===0} onClick={()=>setStep(s=>s-1)}>Etapa anterior</AppButton><AppButton disabled={step===2} onClick={()=>setStep(s=>s+1)}>Próxima etapa</AppButton></Toolbar></section>
  <section className={styles.panel}><h2>Datas e calendário</h2><p className={styles.subtitle}>Data escolhida: {date}</p><AppDialog trigger="Selecionar data" title="Calendário" description="Selecione uma data disponível." confirmLabel="Concluir seleção" onOpen={()=>setDraftDate(date)} onConfirm={()=>{setDate(draftDate);setNote("Data selecionada.");}}><AppCalendar label="Data do evento" value={draftDate} onChange={setDraftDate} initialMonth="2030-06" min="2030-06-01" max="2030-08-31"/></AppDialog></section>
  <section className={styles.panel}><h2>Feedback e apresentação</h2><InlineMessage>Informação de demonstração.</InlineMessage><div className={[styles.notice,styles.success].join(" ")}>Operação concluída.</div><div className={[styles.notice,styles.warning].join(" ")}>Atenção ao prazo.</div><div className={[styles.notice,styles.danger].join(" ")}>Revise os dados.</div><Avatar name="Convite Plus"/><Money cents={12500}/><DateTime value="2030-06-12T19:00:00Z"/><CopyButton value="https://example.invalid/convite" label="Copiar link de exemplo"/></section>
  <section className={[styles.panel,styles.wide].join(" ")}><h2>Tabela responsiva</h2><DataTable label="eventos" rows={rows} rowKey={r=>r.id} searchText={r=>r.name} pageSize={2} columns={[{key:"name",label:"Evento",cell:r=>r.name,sortValue:r=>r.name},{key:"status",label:"Status",cell:r=><StatusPill domain="event" status={r.status}/>},{key:"value",label:"Valor",cell:r=><Money cents={r.cents}/>,sortValue:r=>r.cents}]} onOpen={r=>setNote("Registro selecionado: "+r.name)}/></section>
 </div>;
}
