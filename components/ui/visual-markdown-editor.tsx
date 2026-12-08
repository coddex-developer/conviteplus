"use client";
import { MarkdownContent } from "./markdown-content";
import { useLayoutEffect, useRef, useState } from "react";

type Props = { id?: string; name?: string; value?: string; defaultValue?: string; onChange?: (value: string) => void; maxLength?: number; placeholder?: string; disabled?: boolean; rows?: number; className?: string };
export function VisualMarkdownEditor({id,name,value,defaultValue,onChange,maxLength,placeholder,disabled,rows=4,className}: Props) {
  const [local,setLocal]=useState(defaultValue ?? "");
  const [more,setMore]=useState(false);
  const [preview,setPreview]=useState(false);
  const ref=useRef<HTMLTextAreaElement>(null);
  const current=value ?? local;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const resize = () => {
      el.style.height = "180px";
      el.style.height = Math.min(360, Math.max(180, el.scrollHeight + el.offsetHeight - el.clientHeight)) + "px";
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [current, preview]);
  function change(next:string) { if(maxLength !== undefined && next.length>maxLength) return; if(value===undefined) setLocal(next); onChange?.(next); }
  function format(before:string,after="") {
    const el=ref.current; if(!el || disabled) return;
    const start=el.selectionStart,end=el.selectionEnd;
    const selected=current.slice(start,end);
    const next=current.slice(0,start)+before+selected+after+current.slice(end);
    if(maxLength!==undefined && next.length>maxLength) return;
    change(next);
    requestAnimationFrame(()=>{if(ref.current===el){el.focus();el.setSelectionRange(start+before.length,end+before.length);}});
  }
  const button=(label:string,before:string,after="")=><button key={label} type="button" disabled={disabled} aria-label={label} className="rounded px-2 py-1 text-sm hover:bg-black/5" onPointerDown={e=>e.preventDefault()} onClick={()=>format(before,after)}>{label}</button>;
  return <div className="min-w-0 rounded-lg border border-current/20">
    <div role="toolbar" aria-label="Formatação de texto" className="flex flex-wrap items-center gap-1 border-b border-current/20 p-1">
      {button("Negrito","**","**")}{button("Itálico","*","*")}{button("Lista","\n- ")}
      <button type="button" disabled={disabled} aria-expanded={more} aria-label="Mais opções" onClick={()=>setMore(v=>!v)} className="rounded px-2 py-1">⋯</button>
      <button type="button" aria-pressed={preview} onClick={()=>setPreview(v=>!v)} className="rounded px-2 py-1">{preview?"Editar":"Visualizar"}</button>
      {more && <div className="flex w-full flex-wrap gap-1">{button("Título","\n## ")}{button("Lista numerada","\n1. ")}{button("Citação","\n> ")}{button("Link","[","](https://)")}</div>}
    </div>
    <textarea hidden={preview} ref={ref} id={id} name={name} value={current} onChange={e=>change(e.target.value)} rows={rows} maxLength={maxLength} placeholder={placeholder} disabled={disabled} style={{ minHeight: 180, maxHeight: 360, overflowY: "auto", resize: "none", fontSize: 16, boxSizing: "border-box" }} className={(preview?"hidden ":"block ")+"w-full rounded-b-lg bg-transparent p-3 leading-relaxed " + (className ?? "")} />
    {preview && <div className="min-h-[180px] max-h-[360px] overflow-y-auto p-3"><MarkdownContent content={current}/></div>}
  </div>;
}
