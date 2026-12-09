"use client";
import {useConfirmAction} from "@/components/ui/use-confirm-action";
import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {EditorContent,useEditor,type Editor} from "@tiptap/react";
import {BubbleMenu} from "@tiptap/react/menus";
import {Extension} from "@tiptap/core";
import Placeholder from "@tiptap/extension-placeholder";
import {Plugin} from "@tiptap/pm/state";
import {toast} from "sonner";
import {richTextExtensions} from "./extensions";
import {EditorToolbar} from "./editor-toolbar";
import {SlashMenu,matchingSlashItems} from "./slash-menu";
import {RichTextRenderer} from "./rich-text-renderer";
import {richTemplates} from "./templates";
import {richDocumentFromLegacy,richTextToPlain,validateRichDocument,safeRichLink,RICH_TEXT_LIMIT,type RichDocument} from "@/lib/rich-text/document";


type Props={id:string;label:string;value?:RichDocument|null;fallback?:string;onChange:(doc:RichDocument,text:string)=>void;placeholder?:string;maxLength?:number;disabled?:boolean;saveState?:string;allowImages?:boolean;actionTarget?:"#invitation-rsvp-title"|"#ticket-purchase"};
type Slash={from:number;to:number;query:string;active:number};
// BubbleMenu dispatches an options transaction when this callback changes.
// Keep it stable while useEditor re-renders on document/selection transactions.
const shouldShowFormattingMenu=({editor,state}:{editor:Editor;state:Editor["state"]})=>editor.isEditable&&!state.selection.empty&&!editor.isActive("image");
export function RichTextEditor({id,label,value,fallback="",onChange,placeholder="Escreva sua mensagem… Digite / para inserir blocos.",maxLength=RICH_TEXT_LIMIT,disabled=false,saveState,allowImages=true,actionTarget="#invitation-rsvp-title"}:Props){
 const {confirmAction,confirmationDialog}=useConfirmAction();
 const [count,setCount]=useState(()=>richTextToPlain(richDocumentFromLegacy(value,fallback)).length);
 const [slash,setSlash]=useState<Slash|null>(null),slashRef=useRef<Slash|null>(null);
 const [panel,setPanel]=useState<"link"|"image"|"action"|null>(null),[url,setUrl]=useState(""),[actionLabel,setActionLabel]=useState(""),[alt,setAlt]=useState(""),[caption,setCaption]=useState(""),[uploading,setUploading]=useState(false);
 const [preview,setPreview]=useState<"none"|"mobile"|"desktop">("none"),[doc,setDoc]=useState(()=>richDocumentFromLegacy(value,fallback));
 const editorRef=useRef<Editor|null>(null),changeRef=useRef(onChange),last=useRef(JSON.stringify(doc));
 useLayoutEffect(()=>{changeRef.current=onChange;},[onChange]);
 const upload=useCallback(async(file:File,description="",title="")=>{
  if(!allowImages||!editorRef.current||disabled)return;
  setUploading(true);try{
   if(!["image/jpeg","image/png","image/webp"].includes(file.type)||file.size<=0||file.size>4*1024*1024)throw Error("Selecione JPG, PNG ou WebP de até 4 MB.");
   const body=new FormData();body.set("file",file);const response=await fetch("/api/organizador/uploads/rich-image",{method:"POST",body,cache:"no-store"});const result=await response.json();if(!response.ok||typeof result.url!=="string")throw Error(result.message??"Falha no envio da imagem.");const src=result.url;
   const editor=editorRef.current;if(!editor||editor.isDestroyed)return;
   editor.chain().focus().setImage({src,alt:description||file.name.slice(0,120),title}).run();setPanel(null);
  }catch(e){toast.error(e instanceof Error?e.message:"Falha ao enviar imagem.");}finally{setUploading(false);}
 },[allowImages,disabled]);
 function setSlashState(next:Slash|null){const old=slashRef.current;if(old===next||(old&&next&&old.from===next.from&&old.to===next.to&&old.query===next.query&&old.active===next.active))return;slashRef.current=next;setSlash(next);}
 function inspect(editor:Editor){
  const {selection}=editor.state;if(!selection.empty){setSlashState(null);return;}
  const p=selection.$from;const before=p.parent.textBetween(0,p.parentOffset);const match=/(?:^|\s)\/([^\s/]*)$/.exec(before);
  if(!match){setSlashState(null);return;}
  const from=selection.from-match[1].length-1;const old=slashRef.current;
  setSlashState({from,to:selection.from,query:match[1],active:old?.query===match[1]?old.active:0});
 }
 function openImage(){if(!allowImages){toast.info("Envio de imagens indisponível neste campo.");return;}setAlt("");setCaption("");setPanel("image");}
 function choose(index:number){const editor=editorRef.current,current=slashRef.current;if(!editor||!current)return;const item=matchingSlashItems(current.query)[index];if(!item)return;setSlashState(null);editor.chain().focus().deleteRange({from:current.from,to:current.to}).run();if(item.label==="Botão de ação"){setActionLabel(actionTarget==="#ticket-purchase"?"Escolher ingresso":"Confirmar presença");setUrl(actionTarget);setPanel("action");return;}item.apply(editor,openImage);}
 const editor=useEditor({
  immediatelyRender:false,shouldRerenderOnTransaction:true,
  extensions:[...richTextExtensions(),Placeholder.configure({placeholder}),Extension.create({name:"conviteplusContentGuard",addProseMirrorPlugins(){return [new Plugin({filterTransaction(tr){if(!tr.docChanged)return true;return Boolean(validateRichDocument(tr.doc.toJSON(),maxLength));}})];}})],
  content:richDocumentFromLegacy(value,fallback),editable:!disabled,
  editorProps:{attributes:{id,role:"textbox","aria-label":label,"aria-multiline":"true",class:"cp-rich-content prose max-w-none min-h-36 px-4 py-3 outline-none"},
   handleKeyDown(_view,event){const current=slashRef.current;if(!current)return false;const items=matchingSlashItems(current.query);if(event.key==="Escape"){setSlashState(null);return true;}if(event.key==="ArrowDown"||event.key==="ArrowUp"){if(items.length)setSlashState({...current,active:(current.active+(event.key==="ArrowDown"?1:-1)+items.length)%items.length});return true;}if(event.key==="Enter"&&items.length){choose(current.active);return true;}return false;},
   handleDrop(_view,event,_slice,moved){const file=event.dataTransfer?.files?.[0];if(moved||!file||!allowImages)return false;event.preventDefault();void upload(file);return true;},
   handlePaste(_view,event){const file=Array.from(event.clipboardData?.files??[]).find(f=>f.type.startsWith("image/"));if(!file||!allowImages)return false;event.preventDefault();void upload(file);return true;},
  },
  onCreate:({editor})=>{editorRef.current=editor;},
  onUpdate:({editor})=>{const next=validateRichDocument(editor.getJSON(),maxLength);if(!next)return;const sig=JSON.stringify(next);if(sig===last.current)return;last.current=sig;setDoc(next);const text=richTextToPlain(next);setCount(text.length);changeRef.current(next,text);inspect(editor);},
  onSelectionUpdate:({editor})=>inspect(editor),
 });
 useEffect(()=>{editorRef.current=editor;return()=>{editorRef.current=null;};},[editor]);
 useEffect(()=>{if(!editor||editor.isEditable===!disabled)return;editor.setEditable(!disabled,false);},[editor,disabled]);
 useEffect(()=>{if(!editor)return;const next=richDocumentFromLegacy(value,fallback),sig=JSON.stringify(next);if(sig===last.current)return;last.current=sig;if(JSON.stringify(editor.getJSON())!==sig)editor.commands.setContent(next,{emitUpdate:false});setDoc(next);setCount(richTextToPlain(next).length);},[editor,value,fallback]);
 if(!editor)return <div className="rounded-xl border border-app-line p-4 text-sm">Preparando editor…</div>;
 return <div className="space-y-2">
  <div className="flex flex-wrap items-center justify-between gap-2"><label htmlFor={id} className="font-medium text-sm">{label}</label><select aria-label="Modelos prontos" className="rounded-lg border border-app-line bg-app-surface p-2 text-sm" value="" disabled={disabled} onChange={async e=>{const template=richTemplates[e.target.value];if(template&&(!count||await confirmAction("Substituir o conteúdo atual pelo modelo?",{title:"Substituir conteúdo?",confirmLabel:"Usar modelo"}))&&!editor.isDestroyed)editor.commands.setContent(template);}}><option value="">Modelos prontos</option>{Object.keys(richTemplates).map(name=><option key={name}>{name}</option>)}</select></div>
  <div className="rounded-2xl border border-app-line bg-app-surface focus-within:ring-2 focus-within:ring-app-brand/30">
   {!disabled&&<div className="sticky top-0 z-10 rounded-t-2xl border-b border-app-line bg-app-surface p-2"><EditorToolbar editor={editor} onLink={()=>{setUrl(String(editor.getAttributes("link").href??""));setPanel("link");}} onImage={openImage}/></div>}
   <EditorContent editor={editor}/>
   {!disabled&&<BubbleMenu editor={editor} pluginKey={id+"-bubble"} shouldShow={shouldShowFormattingMenu}><div className="rounded-xl border border-app-line bg-app-surface p-1 shadow-app-lg"><EditorToolbar compact editor={editor} onImage={openImage} onLink={()=>{setUrl(String(editor.getAttributes("link").href??""));setPanel("link");}}/></div></BubbleMenu>}
   {slash&&!disabled&&<div className="px-3 pb-3"><SlashMenu query={slash.query} active={slash.active} onSelect={choose}/></div>}
   {panel==="link"&&<div className="space-y-2 border-t border-app-line p-3"><label htmlFor={id+"-url"} className="text-sm">Endereço do link</label><input id={id+"-url"} type="url" className="w-full rounded-lg border border-app-line bg-app-surface p-2" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://"/><div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg bg-app-brand px-3 py-2 text-white" onClick={()=>{const href=safeRichLink(url);if(!href){toast.error("Informe um link permitido.");return;}editor.chain().focus().extendMarkRange("link").setLink({href}).run();setPanel(null);}}>Aplicar</button><button type="button" className="rounded-lg border p-2" onClick={()=>{editor.chain().focus().unsetLink().run();setPanel(null);}}>Remover link</button><button type="button" className="rounded-lg border p-2" onClick={()=>setPanel(null)}>Cancelar</button></div></div>}
   {panel==="action"&&<div className="space-y-2 border-t border-app-line p-3"><label className="block text-sm">Texto do botão<input value={actionLabel} maxLength={100} onChange={e=>setActionLabel(e.target.value)} className="block w-full rounded-lg border border-app-line bg-app-surface p-2"/></label><label className="block text-sm">Destino do botão<input value={url} onChange={e=>setUrl(e.target.value)} className="block w-full rounded-lg border border-app-line bg-app-surface p-2"/></label><div className="flex gap-2"><button type="button" className="rounded-lg bg-app-brand px-3 py-2 text-white" onClick={()=>{const href=safeRichLink(url);if(!href||!actionLabel.trim()){toast.error("Informe o texto e um destino permitido.");return;}editor.chain().focus().insertContent({type:"actionButton",attrs:{label:actionLabel.trim(),href}}).run();setPanel(null);}}>Inserir botão</button><button type="button" className="rounded-lg border p-2" onClick={()=>setPanel(null)}>Cancelar</button></div></div>}
   {panel==="image"&&<div className="space-y-2 border-t border-app-line p-3"><label className="block text-sm">Texto alternativo<input className="block w-full rounded-lg border border-app-line bg-app-surface p-2" value={alt} maxLength={240} onChange={e=>setAlt(e.target.value)}/></label><label className="block text-sm">Legenda<input className="block w-full rounded-lg border border-app-line bg-app-surface p-2" value={caption} maxLength={240} onChange={e=>setCaption(e.target.value)}/></label><label className="block text-sm">Imagem (JPG, PNG ou WebP até 4 MB)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f,alt,caption);}} className="block w-full rounded-lg border border-app-line p-2"/></label><button type="button" disabled={uploading} onClick={()=>setPanel(null)} className="rounded-lg border p-2">Cancelar</button></div>}
  </div>
  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-app-ink-muted"><span>{uploading?"Enviando imagem…":saveState??"Alterações prontas para salvar"} · {count}/{maxLength}</span><div className="flex gap-2"><button type="button" onClick={()=>setPreview(preview==="desktop"?"none":"desktop")}>Prévia desktop</button><button type="button" onClick={()=>setPreview(preview==="mobile"?"none":"mobile")}>Prévia mobile</button></div></div>
  {preview!=="none"&&<div className={"mx-auto rounded-2xl border border-app-line bg-app-surface p-4 "+(preview==="mobile"?"max-w-[375px]":"w-full")}><RichTextRenderer value={doc}/></div>}
  {confirmationDialog}
 </div>;
}
