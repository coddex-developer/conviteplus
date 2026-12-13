"use client";
import {useEffect,useId,useRef,useState,type AriaAttributes} from "react";
import {timeError,validTime} from "@/lib/ui-time";
import {cn} from "cn";
import {Clock} from "lucide-react";

type Props={
 id?:string;name?:string;value:string;onValueChange:(value:string)=>void;
 min?:string;max?:string;required?:boolean;disabled?:boolean;className?:string;timeZoneLabel?:string;
 "aria-label"?:string;"aria-invalid"?:AriaAttributes["aria-invalid"];
};

/** Native browser time picker, with the existing HH:mm contract and inline validation. */
export function TimePicker({id:provided,name,value,onValueChange,min,max,required=false,disabled=false,className,timeZoneLabel="Horário de Brasília","aria-label":label,"aria-invalid":externalInvalid}:Props){
 const generated=useId(),id=provided??generated;
 const input=useRef<HTMLInputElement>(null);
 const [attempted,setAttempted]=useState(false);
 const message=timeError(value,required,min,max);
 useEffect(()=>{input.current?.setCustomValidity(message);},[message]);
 const visibleError=attempted&&Boolean(message)&&!disabled;
 return <div className="w-full min-w-0 max-w-full space-y-1">
  <div className="relative w-full min-w-0 max-w-full">
  <input ref={input} id={id} name={name} type="time" step={60}
   value={validTime(value)?value:""} min={min} max={max} required={required} disabled={disabled}
   aria-label={label} aria-invalid={externalInvalid||visibleError}
   aria-describedby={id+"-time-zone"+(visibleError?" "+id+"-time-error":"")}
   className={cn("block box-border min-h-11 w-full min-w-0 max-w-full appearance-auto rounded-app-xl border border-app-line-strong bg-app-surface px-3 py-2 text-sm font-medium tabular-nums text-app-ink outline-none focus-visible:ring-2 focus-visible:ring-app-ring disabled:opacity-60 [color-scheme:light] dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:opacity-0",className,"pr-10")}
   onChange={event=>{const next=event.currentTarget.value;event.currentTarget.setCustomValidity(timeError(next,required,min,max));onValueChange(next);}}
   onBlur={()=>setAttempted(true)}
   onInvalid={event=>{event.preventDefault();setAttempted(true);event.currentTarget.focus();}}/>
  <Clock aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-app-ink-muted"/>
  </div>
  <span id={id+"-time-zone"} className="sr-only">{timeZoneLabel}</span>
  {visibleError&&<p id={id+"-time-error"} role="alert" className="text-xs text-app-danger-ink">{message}</p>}
 </div>;
}
