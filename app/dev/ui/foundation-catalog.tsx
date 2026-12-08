"use client";
import {useEffect,useState} from "react";
import {Toaster} from "@/components/ui/sonner";
import {ImageUpload} from "@/components/ui/foundation/image-upload";
import {toast} from "sonner";
import {AppButton} from "@/components/ui/foundation/app-button";
import {AppInput,AppSelect,AppTextarea} from "@/components/ui/foundation/fields";
import {AppDialog} from "@/components/ui/foundation/app-dialog";
import {themeCookie,type AppTheme} from "@/components/ui/foundation/theme";
import {CatalogPatterns} from "./catalog-patterns";
import {StatusPill} from "@/components/ui/foundation/status-pill";
import styles from "@/components/ui/foundation/foundation-styles";

export function FoundationCatalog({initialTheme}:{initialTheme:AppTheme}){
 const [theme,setTheme]=useState<AppTheme>(initialTheme);
 const [ready,setReady]=useState(false);
 useEffect(()=>{const id=requestAnimationFrame(()=>setReady(true));return()=>cancelAnimationFrame(id);},[]);
 useEffect(()=>{document.cookie=themeCookie(theme,window.location.protocol==="https:");},[theme]);
 const [message,setMessage]=useState("");
 const [image,setImage]=useState<File|null>(null);
 return <div className={styles.scope} data-cp-app-scope="candidate" data-foundation-ready={ready?"true":"false"} data-theme={theme}>
  <Toaster id="cp-catalog" theme={theme} position="bottom-right" richColors closeButton/>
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
    </div><p role="status" data-foundation-action-status className={styles.subtitle}>{message}</p></section>
    <section className={styles.panel}><h2>Formulários</h2>
     <AppInput label="Nome do evento" placeholder="Ex.: Celebração" required hint="Use um nome fácil de reconhecer."/>
     <AppInput label="E-mail" type="email" defaultValue="exemplo" error="Informe um e-mail válido."/>
     <AppSelect label="Ocasião" defaultValue="birthday"><option value="birthday">Aniversário</option><option value="wedding">Casamento</option></AppSelect>
     <AppTextarea label="Descrição" placeholder="Conte mais sobre o evento." hint="Mensagem de demonstração." maxLength={2000}/>
     <ImageUpload label="Imagem do evento" onChange={setImage}/>
     <p className={styles.subtitle}>{image?"Arquivo pronto para salvar: "+image.name:"Nenhum arquivo escolhido."}</p>
    </section>
    <section className={styles.panel}><h2>Modais e confirmações</h2>
     <p className={styles.subtitle}>Foco inicial seguro, navegação por teclado e fechamento por Escape.</p>
     <AppDialog trigger="Editar exemplo" title="Editar evento" description="Alterações apenas na demonstração." confirmLabel="Confirmar edição" onConfirm={()=>setMessage("Edição de demonstração confirmada.")}>
      <AppInput label="Título de exemplo" defaultValue="Celebração"/>
     </AppDialog>
     <AppDialog trigger="Abrir confirmação" title="Excluir exemplo?" description="Esta ação não exclui nenhum dado real." confirmLabel="Confirmar exclusão" destructive onConfirm={()=>setMessage("Exclusão de demonstração confirmada.")}/>
    </section>
    <section className={styles.panel}><h2>Estados do sistema</h2>
     <div className={styles.row}><StatusPill domain="event" status="draft"/><StatusPill domain="event" status="published"/><StatusPill domain="order" status="pending"/><StatusPill domain="ticket" status="used"/><StatusPill domain="subscription" status="past_due"/><StatusPill domain="invitation" status="confirmed"/></div>
    </section>
   </div>
   <section className={styles.panel}><h2>Notificações personalizadas</h2><div className={styles.row}>
    <AppButton onClick={()=>toast.success("Alterações salvas",{toasterId:"cp-catalog",description:"Demonstração concluída com sucesso."})}>Toast de sucesso</AppButton>
    <AppButton variant="secondary" onClick={()=>toast.warning("Atenção",{toasterId:"cp-catalog",description:"Revise os campos antes de continuar."})}>Toast de aviso</AppButton>
    <AppButton variant="destructive" onClick={()=>toast.error("Não foi possível salvar",{toasterId:"cp-catalog",description:"Tente novamente."})}>Toast de erro</AppButton>
   </div></section>
   <CatalogPatterns/>
  </main>
 </div>;
}
