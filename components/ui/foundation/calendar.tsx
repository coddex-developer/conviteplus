"use client";
import {useId,useState,useRef,type KeyboardEvent} from "react";
import {ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,CalendarDays,Check} from "lucide-react";
import {AppButton} from "./app-button";
import {formatDate} from "./format";
import {validCivilDate,monthDays,moveMonth,moveDay} from "./calendar-date";
import styles from "./foundation.module.css";
const weekdays=["Seg","Ter","Qua","Qui","Sex","Sáb","Dom"];
const fmt=new Intl.DateTimeFormat("pt-BR",{month:"long",year:"numeric",timeZone:"UTC"});
const dayLabel=new Intl.DateTimeFormat("pt-BR",{dateStyle:"full",timeZone:"UTC"});
export function AppCalendar({label,value,onChange,initialMonth,min="0001-01-01",max="9999-12-31"}:{label:string;value:string;onChange:(date:string)=>void;initialMonth:string;min?:string;max?:string}){
 const id=useId(),grid=useRef<HTMLDivElement>(null);
 const start=validCivilDate(value)?value:validCivilDate(initialMonth+"-01")?initialMonth+"-01":min;
 const [month,setMonth]=useState(()=> (start<min?min:start>max?max:start).slice(0,7));
 const days=monthDays(month),available=days.filter((d):d is string=>!!d&&d>=min&&d<=max);
 const [focused,setFocused]=useState(value);
 const active=available.includes(focused)?focused:available.includes(value)?value:available[0];
 function allowed(delta:number){const next=moveMonth(month,delta);return next!==month&&next>=min.slice(0,7)&&next<=max.slice(0,7);}
 function go(delta:number){if(allowed(delta))setMonth(moveMonth(month,delta));}
 function keyboard(e:KeyboardEvent<HTMLButtonElement>,date:string){
  const delta:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
  if(!Object.hasOwn(delta,e.key))return;
  e.preventDefault();const next=moveDay(date,delta[e.key],min,max);
  setFocused(next);setMonth(next.slice(0,7));
  requestAnimationFrame(()=>grid.current?.querySelector<HTMLButtonElement>('[data-day="'+next+'"]')?.focus());
 }
 return <div className={styles.calendarCard} role="group" aria-labelledby={id}>
  <div className={styles.row}><CalendarDays size={20} aria-hidden="true"/><p id={id} className={styles.label}>{label}</p></div>
  <div className={styles.calendarHead}>
   <AppButton className={styles.calendarNav} aria-label="Ano anterior" variant="secondary" disabled={!allowed(-12)} onClick={()=>go(-12)}><ChevronsLeft size={18} aria-hidden="true"/></AppButton>
   <AppButton className={styles.calendarNav} aria-label="Mês anterior" variant="secondary" disabled={!allowed(-1)} onClick={()=>go(-1)}><ChevronLeft size={18} aria-hidden="true"/></AppButton>
   <strong aria-live="polite">{fmt.format(new Date(month+"-01T00:00:00Z"))}</strong>
   <AppButton className={styles.calendarNav} aria-label="Próximo mês" variant="secondary" disabled={!allowed(1)} onClick={()=>go(1)}><ChevronRight size={18} aria-hidden="true"/></AppButton>
   <AppButton className={styles.calendarNav} aria-label="Próximo ano" variant="secondary" disabled={!allowed(12)} onClick={()=>go(12)}><ChevronsRight size={18} aria-hidden="true"/></AppButton>
  </div>
  <div ref={grid} className={styles.calendar}>{weekdays.map(d=><span key={d} className={styles.weekday} aria-hidden="true">{d}</span>)}{days.map((iso,i)=>iso?<AppButton key={iso} data-day={iso} className={styles.day} variant={value===iso?"primary":"secondary"} aria-label={dayLabel.format(new Date(iso+"T00:00:00Z"))} aria-pressed={value===iso} tabIndex={iso===active?0:-1} disabled={iso<min||iso>max} onFocus={()=>setFocused(iso)} onKeyDown={e=>keyboard(e,iso)} onClick={()=>onChange(iso)}>{Number(iso.slice(-2))}</AppButton>:<span key={"blank"+i} aria-hidden="true"/>)}</div>
  <div className={styles.calendarSelected}><Check size={18} aria-hidden="true"/><span>{validCivilDate(value)?formatDate(value):"Nenhuma data selecionada"}</span></div>
 </div>;
}
