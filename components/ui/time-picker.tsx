"use client";
import {useEffect,useId,useRef,useState,type AriaAttributes} from "react";
import {Clock3,ChevronUp,ChevronDown} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/field";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {timeError,validTime} from "@/lib/ui-time";
import {cn} from "cn";

type Props={
 id?:string;name?:string;value:string;onValueChange:(value:string)=>void;
 min?:string;max?:string;required?:boolean;disabled?:boolean;className?:string;timeZoneLabel?:string;
 "aria-label"?:string;"aria-invalid"?:AriaAttributes["aria-invalid"];
};
export function TimePicker({id:provided,name,value,onValueChange,min,max,required=false,disabled=false,className,timeZoneLabel="Horário de Brasília","aria-label":label,"aria-invalid":externalInvalid}:Props){
 const generated=useId(),id=provided??generated;
 const proxy=useRef<HTMLInputElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [open,setOpen]=useState(false),[hour,setHour]=useState(""),[minute,setMinute]=useState(""),[attempted,setAttempted]=useState(false);
 const message=timeError(value,required,min,max);
 useEffect(()=>{proxy.current?.setCustomValidity(message);},[message]);
 const draft=hour&&minute?hour.padStart(2,"0")+":"+minute.padStart(2,"0"):"";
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
   <DialogContent className="w-[calc(100%-2rem)] max-w-[22rem] gap-4">
    <DialogHeader><DialogTitle>Selecionar horário</DialogTitle><DialogDescription>{timeZoneLabel} · 24 horas</DialogDescription></DialogHeader>
    <div className="mx-auto grid w-full max-w-[17rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3">
     <TimeSegment label="Hora" value={hour} onChange={setHour} max={23}/>
     <span aria-hidden="true" className="mt-5 text-2xl font-semibold text-app-ink-muted">:</span>
     <TimeSegment label="Minuto" value={minute} onChange={setMinute} max={59}/>
    </div>
    {(min||max)&&<p className="text-xs text-app-ink-muted">{min?"A partir de "+min:""}{min&&max?" · ":""}{max?"Até "+max:""}</p>}
    {draft&&draftError&&<p role="status" className="text-xs text-app-danger-ink">{draftError}</p>}
    <div className="flex flex-wrap justify-end gap-2">{!required&&value&&<Button type="button" variant="ghost" className="min-h-11" onClick={()=>commit("")}>Limpar horário</Button>}<Button type="button" variant="outline" className="min-h-11" onClick={()=>setOpen(false)}>Cancelar</Button><Button type="button" className="min-h-11" disabled={Boolean(draftError)} onClick={()=>commit(draft)}>Confirmar horário</Button></div>
   </DialogContent>
  </Dialog>
  <input ref={proxy} type="text" name={name} value={value} required={required} disabled={disabled} tabIndex={-1} aria-hidden="true" className="sr-only" onChange={()=>{}} onInvalid={e=>{e.preventDefault();setAttempted(true);trigger.current?.focus();}}/>
  {attempted&&message&&<p id={id+"-time-error"} role="alert" className="text-xs text-app-danger-ink">{message}</p>}
 </div>;
}

/** Two compact editable segments. No grid of choices or native time picker. */
function TimeSegment({label,value,onChange,max}:{label:string;value:string;onChange:(value:string)=>void;max:number}){
 function step(delta:number){
  const n=value===""?0:Number(value);
  onChange(String(((n+delta)%(max+1)+max+1)%(max+1)).padStart(2,"0"));
 }
 return <div className="min-w-0 space-y-1.5">
  <span className="block text-center text-xs font-medium text-app-ink-muted">{label}</span>
  <div className="flex items-center gap-1 rounded-app-xl border border-app-line bg-app-surface-muted p-1">
   <Input aria-label={label} inputMode="numeric" autoComplete="off" maxLength={2} placeholder="00" value={value}
    onChange={e=>onChange(e.currentTarget.value.replace(/\D/g,"").slice(0,2))}
    onBlur={()=>{if(value.length===1)onChange(value.padStart(2,"0"));}}
    onKeyDown={e=>{if(e.key==="ArrowUp"||e.key==="ArrowDown"){e.preventDefault();step(e.key==="ArrowUp"?1:-1);}}}
    className="h-[5.75rem] min-w-0 flex-1 border-0 bg-transparent px-1 text-center text-2xl font-semibold tabular-nums shadow-none"/>
   <div className="flex shrink-0 flex-col gap-0.5">
    <Button type="button" variant="ghost" size="sm" aria-label={"Aumentar "+label.toLowerCase()} className="min-h-11 min-w-11 px-0" onClick={()=>step(1)}><ChevronUp aria-hidden="true" className="size-4"/></Button>
    <Button type="button" variant="ghost" size="sm" aria-label={"Diminuir "+label.toLowerCase()} className="min-h-11 min-w-11 px-0" onClick={()=>step(-1)}><ChevronDown aria-hidden="true" className="size-4"/></Button>
   </div>
  </div>
 </div>;
}
