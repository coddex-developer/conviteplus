"use client";
import {useState,type ReactNode} from "react";
import {AppButton} from "./app-button";
import styles from "./foundation.module.css";
import {formatMoney,formatDateTime} from "./format";
export function PageHeader({title,description,actions,breadcrumbs}:{title:string;description?:string;actions?:ReactNode;breadcrumbs?:ReactNode}){
 return <header className={styles.header}>{breadcrumbs}<div className={styles.headerActions}><div><h1 className={styles.title}>{title}</h1>{description&&<p className={styles.subtitle}>{description}</p>}</div>{actions}</div></header>;
}
export function PageShell({children}:{children:ReactNode}){return <div className={styles.shell}>{children}</div>;}
export function FormSection({title,description,children}:{title:string;description?:string;children:ReactNode}){return <fieldset className={styles.fieldset}><legend className={styles.dialogTitle}>{title}</legend>{description&&<p className={styles.subtitle}>{description}</p>}{children}</fieldset>;}
export function Toolbar({children}:{children:ReactNode}){return <div className={styles.toolbar}>{children}</div>;}
export function InlineMessage({tone="info",children}:{tone?:"info"|"success"|"warning"|"danger";children:ReactNode}){return <div className={[styles.notice,styles[tone]].join(" ")} role={tone==="danger"?"alert":"status"}>{children}</div>;}
export function CopyButton({value,label="Copiar"}:{value:string;label?:string}){
 const [result,setResult]=useState("");
 async function copy(){try{await navigator.clipboard.writeText(value);setResult("Copiado.");}catch{setResult("Não foi possível copiar. Selecione o texto manualmente.");}}
 return <div className={styles.stack}><AppButton variant="secondary" onClick={()=>void copy()}>{label}</AppButton><span aria-live="polite" className={styles.subtitle}>{result}</span></div>;
}
export function Avatar({name}:{name:string}){return <span className={styles.avatar} role="img" aria-label={name}>{name.trim().split(/\s+/).filter(Boolean).slice(0,2).map(s=>s[0]?.toUpperCase()).join("")||"?"}</span>;}
export function Money({cents}:{cents:number}){return <span className={styles.numeric}>{formatMoney(cents)}</span>;}
export function DateTime({value}:{value:string}){return <time dateTime={value}>{formatDateTime(value)}</time>;}
export function Pagination({page,totalPages,onChange}:{page:number;totalPages:number;onChange:(page:number)=>void}){return <nav className={styles.pagination} aria-label="Paginação"><AppButton variant="secondary" disabled={page<=1} onClick={()=>onChange(page-1)}>Anterior</AppButton><span aria-live="polite">Página {page} de {totalPages}</span><AppButton variant="secondary" disabled={page>=totalPages} onClick={()=>onChange(page+1)}>Próxima</AppButton></nav>;}
