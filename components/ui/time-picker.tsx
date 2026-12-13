"use client";
import {useEffect,useId,useRef,useState,type AriaAttributes} from "react";
import {timeError,validTime} from "@/lib/ui-time";
import {cn} from "cn";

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
 return <div className="min-w-0 space-y-1">
  <input ref={input} id={id} name={name} type="time" step={60}
   value={validTime(value)?value:""} min={min} max={max} required={required} disabled={disabled}
   aria-label={label} aria-invalid={externalInvalid||visibleError}
   aria-describedby={id+"-time-zone"+(visibleError?" "+id+"-time-error":"")}
   className={cn("block min-h-11 w-full min-w-0 appearance-auto rounded-app-xl border border-app-line-strong bg-app-surface px-3 py-2 text-sm font-medium tabular-nums text-app-ink outline-none focus-visible:ring-2 focus-visible:ring-app-ring disabled:opacity-60 [color-scheme:light] dark:[color-scheme:dark]",className)}
   onChange={event=>{const next=event.currentTarget.value;event.currentTarget.setCustomValidity(timeError(next,required,min,max));onValueChange(next);}}
   onBlur={()=>setAttempted(true)}
   onInvalid={event=>{event.preventDefault();setAttempted(true);event.currentTarget.focus();}}/>
  <span id={id+"-time-zone"} className="sr-only">{timeZoneLabel}</span>
  {visibleError&&<p id={id+"-time-error"} role="alert" className="text-xs text-app-danger-ink">{message}</p>}
 </div>;
}
