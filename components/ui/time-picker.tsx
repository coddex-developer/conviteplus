"use client";
import {useEffect,useId,useRef,useState,type AriaAttributes} from "react";
import {Clock3} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/field";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {timeError,validTime} from "@/lib/ui-time";
import {cn} from "cn";

type Props={
 id?:string;name?:string;value:string;onValueChange:(value:string)=>void;
 min?:string;max?:string;required?:boolean;disabled?:boolean;className?:string;
 "aria-label"?:string;"aria-invalid"?:AriaAttributes["aria-invalid"];
};
export function TimePicker({id:provided,name,value,onValueChange,min,max,required=false,disabled=false,className,"aria-label":label,"aria-invalid":externalInvalid}:Props){
 const generated=useId(),id=provided??generated;
 const proxy=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[hour,setHour]=useState(""),[minute,setMinute]=useState(""),[attempted,setAttempted]=useState(false);
 const message=timeError(value,required,min,max);
 useEffect(()=>{proxy.current?.setCustomValidity(message);},[message]);
 const draft=hour.length===2&&minute.length===2?hour+":"+minute:"";
 const draftError=timeError(draft,true,min,max);
 function changeOpen(next:boolean){
  if(next&&disabled)return;
  if(next){const seed=validTime(value)?value:validTime(min??"")?min!:"";setHour(seed.slice(0,2));setMinute(seed.slice(3,5));}
  setOpen(next);
 }
 function commit(next:string){onValueChange(next);setAttempted(false);setOpen(false);}
 return <div className="min-w-0 space-y-1">
  <Dialog open={open} onOpenChange={changeOpen}>
   <DialogTrigger ref={trigger} id={id} type="button" disabled={disabled} aria-label={label?label+(value?": "+value:""):undefined} aria-invalid={externalInvalid||Boolean(attempted&&message)} aria-describedby={attempted&&message?id+"-time-error":undefined} className={cn("flex min-h-11 w-full min-w-0 items-center justify-between gap-1 rounded-app-xl border border-app-line-strong bg-app-surface px-3 py-2 text-sm font-medium tabular-nums text-app-ink outline-none focus-visible:ring-2 focus-visible:ring-app-ring disabled:opacity-60",className)}>
    <span className={value?"":"text-app-ink-muted"}>{value||"HH:mm"}</span><Clock3 aria-hidden="true" className="size-4 shrink-0"/>
   </DialogTrigger>
   <DialogContent className="w-[calc(100%-2rem)] sm:max-w-sm">
    <DialogHeader><DialogTitle>Selecionar horário</DialogTitle><DialogDescription>Horário de Brasília, no formato de 24 horas.</DialogDescription></DialogHeader>
    <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3 rounded-app-xl border border-app-line bg-app-surface-muted p-3">
     <label className="space-y-1 text-sm font-medium">Hora<Input aria-label="Hora" inputMode="numeric" autoComplete="off" maxLength={2} value={hour} onChange={e=>setHour(e.currentTarget.value.replace(/\D/g,"").slice(0,2))} onBlur={()=>setHour(v=>v.length===1?"0"+v:v)} className="h-14 text-center text-2xl tabular-nums"/></label>
     <span aria-hidden="true" className="pb-3 text-2xl font-semibold">:</span>
     <label className="space-y-1 text-sm font-medium">Minuto<Input aria-label="Minuto" inputMode="numeric" autoComplete="off" maxLength={2} value={minute} onChange={e=>setMinute(e.currentTarget.value.replace(/\D/g,"").slice(0,2))} onBlur={()=>setMinute(v=>v.length===1?"0"+v:v)} className="h-14 text-center text-2xl tabular-nums"/></label>
    </div>
    <div><p className="mb-2 text-xs font-semibold text-app-ink-muted">Selecione a hora</p><div className="grid grid-cols-6 gap-1">{Array.from({length:24},(_,i)=>String(i).padStart(2,"0")).map(h=><Button key={h} type="button" size="sm" variant={hour===h?"default":"outline"} aria-label={h+" horas"} aria-pressed={hour===h} className="min-h-10 rounded-app-md px-1 tabular-nums" onClick={()=>{setHour(h);if(!minute)setMinute("00");}}>{h}</Button>)}</div></div>
    <div><p className="mb-2 text-xs font-semibold text-app-ink-muted">Minutos rápidos</p><div className="grid grid-cols-4 gap-2">{["00","15","30","45"].map(m=><Button key={m} type="button" variant={minute===m?"default":"outline"} aria-label={m+" minutos"} aria-pressed={minute===m} className="min-h-11 rounded-app-md tabular-nums" onClick={()=>setMinute(m)}>{m}</Button>)}</div></div>
    {(min||max)&&<p className="text-xs text-app-ink-muted">{min?"A partir de "+min:""}{min&&max?" · ":""}{max?"Até "+max:""}</p>}
    {draft&&draftError&&<p role="status" className="text-xs text-app-danger-ink">{draftError}</p>}
    <div className="flex flex-wrap justify-end gap-2">{!required&&value&&<Button type="button" variant="ghost" className="min-h-11" onClick={()=>commit("")}>Limpar horário</Button>}<Button type="button" variant="outline" className="min-h-11" onClick={()=>setOpen(false)}>Cancelar</Button><Button type="button" className="min-h-11" disabled={Boolean(draftError)} onClick={()=>commit(draft)}>Confirmar horário</Button></div>
   </DialogContent>
  </Dialog>
  <input ref={proxy} type="text" name={name} value={value} required={required} disabled={disabled} tabIndex={-1} aria-hidden="true" className="sr-only" onChange={()=>{}} onInvalid={e=>{e.preventDefault();setAttempted(true);trigger.current?.focus();}}/>
  {attempted&&message&&<p id={id+"-time-error"} role="alert" className="text-xs text-app-danger-ink">{message}</p>}
 </div>;
}
