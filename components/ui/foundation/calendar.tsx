"use client";
import {useId,useState} from "react";
import {AppButton} from "./app-button";
import {formatDate} from "./format";
import styles from "./foundation.module.css";
const weekdays=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const fmt=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"});
const dayLabel=new Intl.DateTimeFormat("pt-BR",{dateStyle:"full",timeZone:"UTC"});
export function AppCalendar({label,value,onChange,initialMonth,min,max}:{label:string;value:string;onChange:(date:string)=>void;initialMonth:string;min?:string;max?:string}){
 const id=useId(),[month,setMonth]=useState(()=>new Date((value||initialMonth).slice(0,7)+"-01T00:00:00Z"));
 const year=month.getUTCFullYear(),m=month.getUTCMonth(),first=(month.getUTCDay()+6)%7,days=new Date(Date.UTC(year,m+1,0)).getUTCDate();
 function move(delta:number){setMonth(new Date(Date.UTC(year,m+delta,1)));}
 const prev=new Date(Date.UTC(year,m,0)).toISOString().slice(0,10),next=new Date(Date.UTC(year,m+1,1)).toISOString().slice(0,10);
 return <div className={styles.stack} role="group" aria-labelledby={id}>
  <p id={id} className={styles.label}>{label}</p>
  <p className={styles.subtitle}>Data selecionada: {value?formatDate(value):"nenhuma"}</p>
  <div className={styles.calendarHead}><AppButton aria-label="Mês anterior" variant="secondary" disabled={!!min&&prev<min} onClick={()=>move(-1)}>‹</AppButton><strong aria-live="polite">{fmt.format(month)}</strong><AppButton aria-label="Próximo mês" variant="secondary" disabled={!!max&&next>max} onClick={()=>move(1)}>›</AppButton></div>
  <div className={styles.calendar}>{weekdays.map(d=><span key={d} className={styles.subtitle} aria-hidden="true">{d}</span>)}{Array.from({length:first},(_,i)=><span key={"space"+i} aria-hidden="true"/>)}{Array.from({length:days},(_,i)=>{const date=new Date(Date.UTC(year,m,i+1)),iso=date.toISOString().slice(0,10);return <AppButton key={iso} className={styles.day} variant={value===iso?"primary":"secondary"} aria-label={dayLabel.format(date)} aria-pressed={value===iso} disabled={(!!min&&iso<min)||(!!max&&iso>max)} onClick={()=>onChange(iso)}>{i+1}</AppButton>;})}</div>
 </div>;
}
