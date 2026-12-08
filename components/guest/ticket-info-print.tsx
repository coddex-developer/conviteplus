"use client";
import { ControlButton } from "@/components/ui/controls";
export function TicketInfoPrint({title,subtitle,information}:{title:string;subtitle:string;information:string[]}){
 function print(){
  const frame=document.createElement("iframe");frame.title="Informações do ingresso";frame.setAttribute("aria-hidden","true");Object.assign(frame.style,{position:"fixed",width:"1px",height:"1px",opacity:"0",pointerEvents:"none",border:"0"});document.body.appendChild(frame);
  const doc=frame.contentDocument,w=frame.contentWindow;if(!doc||!w){frame.remove();return;}
  doc.title="Informações do ingresso · ConvitePlus";
  const style=doc.createElement("style");style.textContent="body{font-family:system-ui,sans-serif;padding:24px;color:#111}p{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.5}";doc.head.appendChild(style);
  const heading=doc.createElement("h1");heading.textContent=title;doc.body.appendChild(heading);
  for(const value of [subtitle,"Informações do ingresso — não é autorização de entrada.",...information]){if(!value)continue;const p=doc.createElement("p");p.textContent=value;doc.body.appendChild(p);}
  w.addEventListener("afterprint",()=>frame.remove(),{once:true});w.focus();w.print();setTimeout(()=>frame.remove(),60000);
 }
 return <ControlButton type="button" className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-app-line px-3 text-sm font-semibold" onClick={print}>Imprimir / salvar PDF de informações</ControlButton>;
}
