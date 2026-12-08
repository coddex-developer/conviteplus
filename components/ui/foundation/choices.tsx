"use client";
import {useId,type ComponentProps} from "react";
import styles from "./foundation.module.css";
export function AppCheckbox({label,...props}:Omit<ComponentProps<"input">,"type">&{label:string}){
 return <label className={styles.choice}><input {...props} type="checkbox"/><span>{label}</span></label>;
}
export function AppSwitch({label,...props}:Omit<ComponentProps<"input">,"type">&{label:string}){
 return <label className={styles.choice}><input {...props} type="checkbox" role="switch"/><span>{label}</span></label>;
}
export function AppRadioGroup({label,options,value,onChange}:{label:string;options:readonly {value:string;label:string;disabled?:boolean}[];value:string;onChange:(value:string)=>void}){
 const name=useId();
 return <fieldset className={styles.fieldset}><legend className={styles.label}>{label}</legend>{options.map(option=><label key={option.value} className={styles.choice}><input type="radio" name={name} value={option.value} checked={value===option.value} disabled={option.disabled} onChange={()=>onChange(option.value)}/><span>{option.label}</span></label>)}</fieldset>;
}
