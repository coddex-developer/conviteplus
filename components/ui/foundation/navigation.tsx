"use client";
import {useId,useState,useRef,type ReactNode} from "react";
import {Tabs} from "@base-ui/react/tabs";
import {ChevronDown} from "lucide-react";
import {AppButton} from "./app-button";
import styles from "./foundation.module.css";

export function AppTabs({items}:{items:readonly {id:string;label:string;content:ReactNode}[]}){
 return <Tabs.Root defaultValue={items[0]?.id}>
  <Tabs.List className={styles.tabs} aria-label="Seções">
   {items.map(item=><Tabs.Tab key={item.id} value={item.id} className={styles.tab}>{item.label}</Tabs.Tab>)}
  </Tabs.List>
  {items.map(item=><Tabs.Panel key={item.id} value={item.id} className={styles.tabPanel}>{item.content}</Tabs.Panel>)}
 </Tabs.Root>;
}
// A disclosure of ordinary action buttons, not an ARIA menu with incomplete
// menu keyboard behavior. Tab/Shift+Tab work natively, Escape returns focus.
export function ActionDropdown({label,actions}:{label:string;actions:readonly {id:string;label:string;onSelect:()=>void;disabled?:boolean}[]}){
 const id=useId(),[open,setOpen]=useState(false),trigger=useRef<HTMLButtonElement>(null);
 function close(){setOpen(false);trigger.current?.focus();}
 return <div className={styles.disclosure} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOpen(false);}} onKeyDown={e=>{if(open&&e.key==="Escape"){e.preventDefault();close();}}}>
  <AppButton ref={trigger} variant="secondary" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}>{label}<ChevronDown size={16} aria-hidden="true"/></AppButton>
  <div id={id} className={styles.dropdown} hidden={!open}>{actions.map(a=><AppButton key={a.id} variant="secondary" disabled={a.disabled} onClick={()=>{close();a.onSelect();}}>{a.label}</AppButton>)}</div>
 </div>;
}
export function AppPopover({label,children}:{label:string;children:ReactNode}){
 return <details className={styles.details}><summary className={styles.summary}>{label}</summary><div className={styles.popover}>{children}</div></details>;
}
export function AppTooltip({label,description}:{label:string;description:string}){
 const id=useId();
 return <span className={styles.tooltipWrap}><AppButton variant="secondary" aria-describedby={id}>{label}</AppButton><span role="tooltip" id={id} className={styles.tooltip}>{description}</span></span>;
}
export function Stepper({steps,current}:{steps:readonly string[];current:number}){
 return <ol className={styles.steps} aria-label="Etapas">{steps.map((label,i)=><li key={i} aria-current={i===current?"step":undefined}><span aria-hidden="true" className={styles.stepNumber}>{i<current?"✓":i+1}</span><span>{label}{i<current?" (concluída)":""}</span></li>)}</ol>;
}
