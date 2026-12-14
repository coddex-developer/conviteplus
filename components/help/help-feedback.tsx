"use client";

import {useRef,useState} from "react";
import {Button} from "@/components/ui/button";
import {ThumbsUp,ThumbsDown} from "lucide-react";
import {submitHelpFeedback} from "@/app/ajuda/actions";

export function HelpFeedback({slug,noResult=false}:{slug:string;noResult?:boolean}){
 const [status,setStatus]=useState<"idle"|"pending"|"done"|"error">("idle");
 const busy=useRef(false);
 async function send(vote:"helpful"|"unhelpful"|"noResult"){
  if(busy.current||status==="done")return;
  const key="cp-help-feedback:"+slug;
  try{if(sessionStorage.getItem(key)){setStatus("done");return;}}catch{/* Optional browser storage. */}
  busy.current=true;setStatus("pending");
  try{
   const response=await submitHelpFeedback(slug,vote);
   if(!response.ok)throw Error("feedback");
   try{sessionStorage.setItem(key,"1");}catch{}
   setStatus("done");
  }catch{setStatus("error");}finally{busy.current=false;}
 }
 return <section className="space-y-3 rounded-app-lg border border-app-line bg-app-surface p-4 text-center">
  <h2 className="font-semibold">{noResult?"A resposta que você procura está faltando?":"Este artigo foi útil?"}</h2>
  {status!=="done"&&<div className="flex flex-wrap justify-center gap-2">{noResult?<Button type="button" variant="outline" disabled={status==="pending"} onClick={()=>void send("noResult")}>Informar falta de conteúdo</Button>:<><Button type="button" variant="outline" disabled={status==="pending"} onClick={()=>void send("helpful")}><ThumbsUp aria-hidden="true" className="size-4"/>Sim</Button><Button type="button" variant="outline" disabled={status==="pending"} onClick={()=>void send("unhelpful")}><ThumbsDown aria-hidden="true" className="size-4"/>Não</Button></>}</div>}
  <p role="status" className="text-xs text-app-ink-muted">{status==="done"?"Obrigado pela avaliação.":status==="error"?"Não foi possível registrar. Tente novamente.":status==="pending"?"Registrando…":"Sua avaliação é voluntária e registrada de forma agregada."}</p>
 </section>;
}
