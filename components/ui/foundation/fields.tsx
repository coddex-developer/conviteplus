"use client";
import {useId,type ComponentProps,type ReactNode} from "react";
import {Input,Textarea,Select} from "@/components/ui/field";
import styles from "./foundation.module.css";

type FieldMeta={label:string;hint?:string;error?:string};
function Field({id,label,hint,error,required,children}:FieldMeta&{id:string;required?:boolean;children:ReactNode}){
 return <div className={styles.field}>
  <label className={styles.label} htmlFor={id}>{label}{required&&<span aria-hidden="true"> *</span>}</label>
  {children}
  {hint&&<p id={id+"-hint"} className={styles.hint}>{hint}</p>}
  {error&&<p id={id+"-error"} className={styles.error}>{error}</p>}
 </div>;
}
function described(id:string,hint?:string,error?:string,other?:string){return [other,hint&&id+"-hint",error&&id+"-error"].filter(Boolean).join(" ")||undefined;}
export function AppInput({id:given,label,hint,error,className,...props}:ComponentProps<"input">&FieldMeta){
 const generated=useId(),id=given??generated;
 return <Field {...{id,label,hint,error,required:props.required}}><Input {...props} id={id} className={[styles.control,className].filter(Boolean).join(" ")} aria-invalid={Boolean(error)||props["aria-invalid"]} aria-describedby={described(id,hint,error,props["aria-describedby"])}/></Field>;
}
export function AppTextarea({id:given,label,hint,error,className,...props}:ComponentProps<"textarea">&FieldMeta){
 const generated=useId(),id=given??generated;
 return <Field {...{id,label,hint,error,required:props.required}}><Textarea {...props} id={id} className={[styles.control,className].filter(Boolean).join(" ")} aria-invalid={Boolean(error)||props["aria-invalid"]} aria-describedby={described(id,hint,error,props["aria-describedby"])}/></Field>;
}
export function AppSelect({id:given,label,hint,error,className,children,...props}:ComponentProps<"select">&FieldMeta){
 const generated=useId(),id=given??generated;
 return <Field {...{id,label,hint,error,required:props.required}}><Select {...props} id={id} className={[styles.control,className].filter(Boolean).join(" ")} aria-invalid={Boolean(error)||props["aria-invalid"]} aria-describedby={described(id,hint,error,props["aria-describedby"])}>{children}</Select></Field>;
}
