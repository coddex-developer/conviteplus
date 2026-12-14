"use client";
import {useRef,useState} from "react";
import {ControlButton,ControlInput,ControlTextarea} from "@/components/ui/controls";
import {Button} from "@/components/ui/button";
import {HelpMarkdown,helpImageUrl} from "@/components/help/help-markdown";
import {Bold,Italic,Underline,Strikethrough,Heading2,Heading3,List,ListOrdered,Link2,Image as ImageIcon,Table2,Quote,Code,Minus} from "lucide-react";

export function HelpMarkdownEditor({id,value,onChange,disabled=false}:{id:string;value:string;onChange:(value:string)=>void;disabled?:boolean}){
 const ref=useRef<HTMLTextAreaElement>(null);
 const [preview,setPreview]=useState(false),[insert,setInsert]=useState<"link"|"image"|null>(null),[url,setUrl]=useState(""),[label,setLabel]=useState(""),[error,setError]=useState("");
 const range=useRef({start:0,end:0});
 const max=18000;
 function apply(text:string,start:number,end:number,selectStart?:number,selectEnd?:number){
  const next=value.slice(0,start)+text+value.slice(end);
  if(next.length>max)return;
  onChange(next);
  window.requestAnimationFrame(()=>{ref.current?.focus();ref.current?.setSelectionRange(selectStart??start+text.length,selectEnd??start+text.length);});
 }
 function format(prefix:string,suffix=prefix,placeholder="texto"){
  const ta=ref.current;if(!ta)return;
  const {selectionStart:s,selectionEnd:e}=ta,selected=value.slice(s,e)||placeholder;
  if(s>=prefix.length&&value.slice(s-prefix.length,s)===prefix&&value.slice(e,e+suffix.length)===suffix&&e>s){
   apply(value.slice(s,e),s-prefix.length,e+suffix.length,s-prefix.length,e-prefix.length);return;
  }
  apply(prefix+selected+suffix,s,e,s+prefix.length,s+prefix.length+selected.length);
 }
 function line(prefix:string,placeholder:string){
  const ta=ref.current;if(!ta)return;
  const {selectionStart:s,selectionEnd:e}=ta,start=value.lastIndexOf("\n",Math.max(-1,s-1))+1;
  const endIndex=value.indexOf("\n",e),end=endIndex<0?value.length:endIndex;
  const selected=value.slice(start,end)||placeholder;
  apply(selected.split("\n").map((part,i)=>prefix==="1. "?String(i+1)+". "+part:prefix+part).join("\n"),start,end);
 }
 function block(text:string){
  const ta=ref.current;if(!ta)return;const s=ta.selectionStart,e=ta.selectionEnd;
  const before=s>0&&!value.slice(0,s).endsWith("\n\n")?"\n\n":"",after=e<value.length&&!value.slice(e).startsWith("\n\n")?"\n\n":"";
  apply(before+text+after,s,e);
 }
 function openInsert(kind:"link"|"image"){
  const ta=ref.current;if(!ta)return;
  range.current={start:ta.selectionStart,end:ta.selectionEnd};setLabel(value.slice(ta.selectionStart,ta.selectionEnd));setUrl("");setError("");setInsert(kind);
 }
 function insertLink(){
  const address=url.trim(),caption=label.trim();
  const safeLink=(address.startsWith("/")&&!address.startsWith("//")&&!address.includes("\\")||/^https?:\/\//i.test(address))&&!/\s|[()<>]/.test(address);
  if(!caption||/[\[\]\r\n]/.test(caption)||!(insert==="image"?helpImageUrl(address):safeLink)){setError("Informe um texto e um endereço válido. Imagens precisam estar no armazenamento autorizado ou na pasta de documentação.");return;}
  apply((insert==="image"?"!":"")+"["+caption+"]("+address+")",range.current.start,range.current.end);setInsert(null);
 }

 return <div className="min-w-0 space-y-2">
  <div className="flex flex-wrap items-center justify-between gap-2"><div role="group" aria-label="Modo de edição" className="flex gap-1"><Button type="button" size="sm" variant={!preview?"default":"outline"} aria-pressed={!preview} onClick={()=>{setPreview(false);setInsert(null);}}>Markdown</Button><Button type="button" size="sm" variant={preview?"default":"outline"} aria-pressed={preview} onClick={()=>{setPreview(true);setInsert(null);}}>Prévia</Button></div><span id={id+"-count"} className="text-xs tabular-nums text-app-ink-muted">{value.length}/{max}</span></div>
  {!preview?<div className="cp-simple-editor"><div role="toolbar" aria-label="Formatação do artigo" className="cp-simple-editor-toolbar flex flex-wrap"><ControlButton type="button" title="Negrito" aria-label="Negrito" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>format("**")} className="cp-simple-editor-tool"><Bold aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Itálico" aria-label="Itálico" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>format("*")} className="cp-simple-editor-tool"><Italic aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Sublinhado" aria-label="Sublinhado" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>format("++")} className="cp-simple-editor-tool"><Underline aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Riscado" aria-label="Riscado" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>format("~~")} className="cp-simple-editor-tool"><Strikethrough aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Título" aria-label="Título" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>line("## ","Título")} className="cp-simple-editor-tool"><Heading2 aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Subtítulo" aria-label="Subtítulo" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>line("### ","Subtítulo")} className="cp-simple-editor-tool"><Heading3 aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Lista" aria-label="Lista" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>line("- ","Item")} className="cp-simple-editor-tool"><List aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Lista numerada" aria-label="Lista numerada" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>line("1. ","Etapa")} className="cp-simple-editor-tool"><ListOrdered aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Aviso ou dica" aria-label="Aviso ou dica" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>line("> ","**Dica:** escreva aqui.")} className="cp-simple-editor-tool"><Quote aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Código" aria-label="Código" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>format("`","`","código")} className="cp-simple-editor-tool"><Code aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Link" aria-label="Link" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>openInsert("link")} className="cp-simple-editor-tool"><Link2 aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Imagem" aria-label="Imagem" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>openInsert("image")} className="cp-simple-editor-tool"><ImageIcon aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Tabela" aria-label="Tabela" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>block("| Item | Informação |\n| --- | --- |\n| Exemplo | Descrição |")} className="cp-simple-editor-tool"><Table2 aria-hidden="true" size={18}/></ControlButton>
<ControlButton type="button" title="Separador" aria-label="Separador" disabled={disabled} onMouseDown={event=>event.preventDefault()} onClick={()=>block("---")} className="cp-simple-editor-tool"><Minus aria-hidden="true" size={18}/></ControlButton></div>
    {insert&&<div className="space-y-2 border-y border-app-line p-3"><label className="grid gap-1 text-sm">Texto {insert==="image"?"alternativo da imagem":"do link"}<ControlInput className="h-10 rounded-lg border border-app-line bg-app-canvas px-3" value={label} maxLength={240} onChange={e=>setLabel(e.target.value)}/></label><label className="grid gap-1 text-sm">Endereço<ControlInput className="h-10 rounded-lg border border-app-line bg-app-canvas px-3" value={url} maxLength={2048} onChange={e=>setUrl(e.target.value)} placeholder={insert==="image"?"https://res.cloudinary.com/...":"/ajuda/... ou https://..."}/></label>{error&&<p role="alert" className="text-sm text-app-danger-ink">{error}</p>}<div className="flex gap-2"><Button type="button" size="sm" onClick={insertLink}>Inserir</Button><Button type="button" size="sm" variant="outline" onClick={()=>setInsert(null)}>Cancelar</Button></div></div>}
    <ControlTextarea ref={ref} id={id} value={value} rows={12} maxLength={max} minLength={10} required disabled={disabled} aria-describedby={id+"-count"} placeholder="Escreva o passo a passo do artigo em Markdown..." className="cp-simple-editor-content cp-simple-editor-textarea min-h-64" onChange={e=>onChange(e.target.value)}/>
  </div>:<section id={id} aria-label="Prévia do artigo" className="min-h-40 rounded-app-lg border border-app-line bg-app-surface p-4 sm:p-5">{value.trim()?<HelpMarkdown content={value} showContents/>:<p className="text-sm text-app-ink-muted">Escreva o conteúdo para visualizar o artigo.</p>}</section>}
  <p className="text-xs text-app-ink-muted">Markdown é o formato salvo. Use a prévia para conferir títulos, tabelas, links e imagens antes de publicar.</p>
 </div>;
}
