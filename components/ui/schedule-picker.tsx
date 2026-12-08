"use client";

import { useId, useState } from "react";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/field";

type Props = {
  id?: string;
  name?: string;
  label: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
  withTime?: boolean;
  topLayerCalendar?: boolean;
};

/** Uses the invitation studio calendar; retains the original ISO form payload. */
export function SchedulePicker({id: suppliedId, name, label, value, defaultValue="", onChange, min, max, required=false, disabled=false, className, compact=false, withTime=false, topLayerCalendar=false}: Props) {
  const generatedId=useId();
  const id=suppliedId??generatedId;
  const [internal,setInternal]=useState(defaultValue);
  const [invalid,setInvalid]=useState(false);
  const current=value??internal;
  const [day="",time=""]=current.split("T");
  const minDay=min?.slice(0,10),maxDay=max?.slice(0,10);
  const minTime=day&&day===minDay&&min?.includes("T")?min.slice(11,16):undefined;
  const maxTime=day&&day===maxDay&&max?.includes("T")?max.slice(11,16):undefined;
  const complete=withTime?Boolean(day&&time):Boolean(day);
  function change(next:string){if(value===undefined)setInternal(next);setInvalid(false);onChange?.(next);}
  function selectDay(next:string){
    if(!withTime){change(next);return;}
    if(!next){change("");return;}
    let nextTime=time;
    const lower=next===minDay&&min?.includes("T")?min.slice(11,16):undefined;
    const upper=next===maxDay&&max?.includes("T")?max.slice(11,16):undefined;
    if(nextTime&&((lower&&nextTime<lower)||(upper&&nextTime>upper)))nextTime="";
    change(next+"T"+nextTime);
  }
  return <div className={className}>
    <div className={withTime?"grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)] items-start gap-2":"min-w-0"}>
      <DatePicker id={id} label={label} value={day} onChange={selectDay} min={minDay} max={maxDay} required={required} disabled={disabled} invalid={invalid} compact={compact||withTime} topLayer={topLayerCalendar} placeholder="dd/mm/aaaa"/>
      {withTime&&<div className="min-w-0 col-start-2 row-start-1"><label htmlFor={id+"-time"} className="sr-only">Horário</label><Input id={id+"-time"} aria-label={label+" — horário"} type="time" className="h-11 min-w-0 px-2" value={time} min={minTime} max={maxTime} required={Boolean(day)||required} disabled={disabled||!day} onChange={e=>{e.stopPropagation();change(day+"T"+e.target.value);}}/></div>}
    </div>
    <input type="text" className="sr-only" tabIndex={-1} aria-hidden="true" name={name} value={current} required={required} disabled={disabled} pattern={withTime?"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}":"[0-9]{4}-[0-9]{2}-[0-9]{2}"} onChange={()=>{}} onInvalid={e=>{e.preventDefault();setInvalid(true);document.getElementById(id)?.focus();}}/>
    {invalid&&<p role="alert" className="mt-1 text-xs text-app-danger-ink">{complete?"Confira a data e o horário.":withTime?"Selecione a data e informe o horário.":"Selecione uma data."}</p>}
  </div>;
}
