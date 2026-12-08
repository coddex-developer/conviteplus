"use client";
import { MarkdownContent } from "./markdown-content";
import { useLayoutEffect, useRef, useState } from "react";

type Props = { id?: string; name?: string; value?: string; defaultValue?: string; onChange?: (value: string) => void; maxLength?: number; placeholder?: string; disabled?: boolean; rows?: number; className?: string };

function serialize(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  const body = Array.from(node.childNodes).map(serialize).join("");
  switch (node.tagName) {
    case "B": case "STRONG": return "**"+body+"**";
    case "I": case "EM": return "*"+body+"*";
    case "H1": case "H2": case "H3": return "\n## "+body+"\n";
    case "BLOCKQUOTE": return "\n"+body.split("\n").map(s=>"> "+s).join("\n")+"\n";
    case "BR": return "\n";
    case "LI": return (node.parentElement?.tagName==="OL" ? "1. " : "- ")+body+"\n";
    case "UL": case "OL": return "\n"+body+"\n";
    case "A": { const href=node.getAttribute("href")??""; return /^https?:\/\//i.test(href)? "["+body+"]("+href+")":body; }
    case "P": case "DIV": return body+"\n";
    default: return body;
  }
}
export function VisualMarkdownEditor({id,name,value,defaultValue,onChange,maxLength,placeholder,disabled,rows=4,className}: Props) {
  const [local,setLocal]=useState(defaultValue ?? "");
  const [more,setMore]=useState(false);
  const [mode,setMode]=useState<"visual"|"source"|"preview">("visual");
  const ref=useRef<HTMLTextAreaElement>(null);
  const visual=useRef<HTMLDivElement>(null);
  const rendered=useRef<HTMLDivElement>(null);
  const selection=useRef<Range|null>(null);
  const last=useRef<string|null>(null);
  const current=value ?? local;
  function change(next:string) {
    if(maxLength!==undefined && next.length>maxLength) return false;
    last.current=next;
    if(value===undefined) setLocal(next);
    onChange?.(next);
    return true;
  }
  useLayoutEffect(()=>{
    const el=visual.current;
    if(mode==="visual" && el && rendered.current && (last.current!==current || !el.hasChildNodes())){
      el.replaceChildren(...Array.from(rendered.current.firstElementChild?.childNodes??[]).map(n=>n.cloneNode(true)));
      last.current=current;
    }
    const input=ref.current;
    if(!input || mode!=="source") return;
    const resize=()=>{input.style.height="180px";input.style.height=Math.min(360,Math.max(180,input.scrollHeight+input.offsetHeight-input.clientHeight))+"px";};
    resize();window.addEventListener("resize",resize);return()=>window.removeEventListener("resize",resize);
  },[current,mode]);
  function switchMode(next:typeof mode){last.current=null;selection.current=null;setMode(next);}
  function remember(){const s=window.getSelection();if(s?.rangeCount&&visual.current?.contains(s.getRangeAt(0).commonAncestorContainer))selection.current=s.getRangeAt(0).cloneRange();}
  function readVisual(){const el=visual.current;if(!el)return;const next=Array.from(el.childNodes).map(serialize).join("").replace(/\n+$/,"");if(!change(next)&&rendered.current){el.replaceChildren(...Array.from(rendered.current.firstElementChild?.childNodes??[]).map(n=>n.cloneNode(true)));selection.current=null;}}
  function format(command:string,before:string,after="",arg?:string){
    if(disabled||mode==="preview")return;
    if(mode==="visual"){
      const el=visual.current;if(!el)return;el.focus();
      const s=window.getSelection();if(selection.current&&el.contains(selection.current.commonAncestorContainer)){s?.removeAllRanges();s?.addRange(selection.current);}
      document.execCommand(command,false,arg);readVisual();remember();return;
    }
    const el=ref.current;if(!el)return;const start=el.selectionStart,end=el.selectionEnd;
    if(change(current.slice(0,start)+before+current.slice(start,end)+after+current.slice(end)))requestAnimationFrame(()=>{if(ref.current===el){el.focus();el.setSelectionRange(start+before.length,end+before.length);}});
  }
  const button=(label:string,command:string,before:string,after="",arg?:string)=><button key={label} type="button" disabled={disabled||mode==="preview"} aria-label={label} className="min-h-10 rounded px-2 text-sm hover:bg-black/5" onPointerDown={e=>e.preventDefault()} onClick={()=>format(command,before,after,arg)}>{label}</button>;
  const area="w-full min-h-[180px] max-h-[360px] overflow-y-auto p-3 text-base leading-relaxed break-words";
  return <div className="min-w-0 rounded-lg border border-current/20">
    <div role="toolbar" aria-label="Formatação de texto" className="flex flex-wrap items-center gap-1 border-b border-current/20 p-1">
      {button("Negrito","bold","**","**")}{button("Itálico","italic","*","*")}{button("Lista","insertUnorderedList","\n- ")}
      <button type="button" disabled={disabled} aria-expanded={more} aria-label="Mais opções" onPointerDown={e=>e.preventDefault()} onClick={()=>setMore(v=>!v)} className="min-h-10 rounded px-2">⋯</button>
      <button type="button" onClick={()=>switchMode(mode==="preview"?"visual":"preview")} className="min-h-10 rounded px-2">{mode==="preview"?"Editar":"Visualizar"}</button>
      {more&&<div className="flex w-full flex-wrap gap-1">{button("Título","formatBlock","\n## ","","h2")}{button("Lista numerada","insertOrderedList","\n1. ")}{button("Citação","formatBlock","\n> ","","blockquote")}
      <button type="button" disabled={disabled||mode==="preview"} onPointerDown={e=>e.preventDefault()} onClick={()=>{const url=window.prompt("Endereço do link (https://)");if(url&&/^https?:\/\/[^\s()]+$/i.test(url))format("createLink","[","]("+url+")",url);}}>Link</button>
      <button type="button" onClick={()=>switchMode(mode==="source"?"visual":"source")}>{mode==="source"?"Edição visual":"Markdown manual"}</button></div>}
    </div>
    <div ref={rendered} hidden><MarkdownContent content={current}/></div>
    {mode==="visual"&&<div id={id} ref={visual} role="textbox" aria-multiline="true" aria-label={placeholder??"Texto do evento"} aria-disabled={disabled} contentEditable={!disabled} suppressContentEditableWarning className={area+" whitespace-pre-wrap [&_ul]:list-disc [&_ol]:list-decimal [&_li]:ml-5 [&_h2]:font-bold [&_h3]:font-bold"} onInput={readVisual} onKeyUp={remember} onPointerUp={remember} onBlur={remember} onDrop={e=>e.preventDefault()} onPaste={e=>{e.preventDefault();document.execCommand("insertText",false,e.clipboardData.getData("text/plain"));readVisual();}}/>}
    {mode==="source"&&<textarea id={id} ref={ref} value={current} onChange={e=>change(e.target.value)} rows={rows} maxLength={maxLength} placeholder={placeholder} disabled={disabled} style={{minHeight:180,maxHeight:360,resize:"none",fontSize:16,boxSizing:"border-box"}} className={area+" "+(className??"")}/>}
    {name&&<input type="hidden" name={name} value={current} disabled={disabled}/>}
    {mode==="preview"&&<div className={area}><MarkdownContent content={current}/></div>}
  </div>;
}
