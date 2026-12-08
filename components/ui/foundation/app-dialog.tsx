"use client";
import {useId,useRef,type ReactNode} from "react";
import {AppButton} from "./app-button";
import styles from "./foundation-styles";

type AppDialogProps={
 trigger:string; title:string; description:string; children?:ReactNode;
 confirmLabel:string; onConfirm:()=>void; onOpen?:()=>void; destructive?:boolean; presentation?:"dialog"|"sheet";
};
export function AppDialog({trigger,title,description,children,confirmLabel,onConfirm,onOpen,destructive=false,presentation="dialog"}:AppDialogProps){
 const id=useId();
 const dialog=useRef<HTMLDialogElement>(null);
 const cancel=useRef<HTMLButtonElement>(null);
 const opener=useRef<HTMLButtonElement>(null);
 const open=()=>{
  const el=dialog.current;
  if(!el||el.open)return;
  onOpen?.();
  el.showModal();
  cancel.current?.focus();
 };
 const close=()=>dialog.current?.close();
 return <>
  <AppButton ref={opener} variant={destructive?"destructive":"secondary"} onClick={open}>{trigger}</AppButton>
  <dialog ref={dialog} className={styles.dialog} data-presentation={presentation} aria-labelledby={id+"-title"} aria-describedby={id+"-description"} onClose={()=>opener.current?.focus()}>
   <div className={styles.dialogBody}>
    <header className={styles.header}>
     <h2 id={id+"-title"} className={styles.dialogTitle}>{title}</h2>
     <p id={id+"-description"} className={styles.subtitle}>{description}</p>
    </header>
    {children}
    <div className={styles.dialogActions}>
     <AppButton ref={cancel} variant="secondary" onClick={close}>Cancelar</AppButton>
     <AppButton variant={destructive?"destructive":"primary"} onClick={()=>{onConfirm();close();}}>{confirmLabel}</AppButton>
    </div>
   </div>
  </dialog>
 </>;
}
