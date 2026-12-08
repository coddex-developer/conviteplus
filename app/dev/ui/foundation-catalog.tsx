"use client";
import {useState} from "react";
import {AppButton} from "@/components/ui/foundation/app-button";
import {AppInput,AppSelect,AppTextarea} from "@/components/ui/foundation/fields";
import {StatusPill} from "@/components/ui/foundation/status-pill";
import styles from "@/components/ui/foundation/foundation.module.css";

export function FoundationCatalog(){
 const [theme,setTheme]=useState<"system"|"light"|"dark">("system");
 const [message,setMessage]=useState("");
 return <div className={styles.scope} data-cp-app-scope="candidate" data-theme={theme}>
  <main className={styles.shell}>
   <header className={styles.header}>
    <p className={styles.subtitle}>ConvitePlus · Design system · Etapa 1</p>
    <h1 className={styles.title}>Fundação visual</h1>
    <p className={styles.subtitle}>Catálogo isolado de componentes. Nenhum dado real é alterado.</p>
    <div className={styles.row} role="group" aria-label="Tema do catálogo">
     {(["system","light","dark"] as const).map(value=><AppButton key={value} variant={theme===value?"primary":"secondary"} aria-pressed={theme===value} onClick={()=>setTheme(value)}>{({system:"Sistema",light:"Claro",dark:"Escuro"})[value]}</AppButton>)}
    </div>
   </header>
   <div className={styles.grid}>
    <section className={styles.panel}><h2>Botões</h2><div className={styles.row}>
     <AppButton onClick={()=>setMessage("Ação de demonstração concluída.")}>Continuar</AppButton>
     <AppButton variant="secondary" onClick={()=>setMessage("Alterações descartadas na demonstração.")}>Voltar</AppButton>
     <AppButton variant="destructive" onClick={()=>setMessage("Nenhum registro real foi excluído.")}>Excluir exemplo</AppButton>
     <AppButton disabled>Indisponível</AppButton><AppButton loading>Salvando</AppButton>
    </div><p role="status" className={styles.subtitle}>{message}</p></section>
    <section className={styles.panel}><h2>Formulários</h2>
     <AppInput label="Nome do evento" placeholder="Ex.: Celebração" required hint="Use um nome fácil de reconhecer."/>
     <AppInput label="E-mail" type="email" defaultValue="exemplo" error="Informe um e-mail válido."/>
     <AppSelect label="Ocasião" defaultValue="birthday"><option value="birthday">Aniversário</option><option value="wedding">Casamento</option></AppSelect>
     <AppTextarea label="Descrição" placeholder="Conte mais sobre o evento." hint="Mensagem de demonstração."/>
    </section>
    <section className={styles.panel}><h2>Estados do sistema</h2>
     <div className={styles.row}><StatusPill domain="event" status="draft"/><StatusPill domain="event" status="published"/><StatusPill domain="order" status="pending"/><StatusPill domain="ticket" status="used"/><StatusPill domain="subscription" status="past_due"/><StatusPill domain="invitation" status="confirmed"/></div>
    </section>
   </div>
  </main>
 </div>;
}
