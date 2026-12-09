"use client";
import { useEffect, useId, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Bold,Italic,Underline,Heading1,Heading2,Heading3,List,ListOrdered,Quote,Minus,Link,AlignLeft,AlignCenter,AlignRight,AlignJustify,Undo2,Redo2,ImagePlus,Table2,Info,MoreHorizontal } from "lucide-react";

export function EditorToolbar({editor,onLink,onImage,compact=false}:{editor:Editor;onLink:()=>void;onImage:()=>void;compact?:boolean}){
 const [open, setOpen] = useState(false);
 const root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null), popup = useRef<HTMLDivElement>(null);
 const menuId = useId();
 useEffect(() => {
  if (!open) return;
  popup.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
  const key = (event: KeyboardEvent) => {
   if (event.key !== "Escape") return;
   event.preventDefault();
   setOpen(false);
   trigger.current?.focus();
  };
  document.addEventListener("pointerdown", close);
  document.addEventListener("keydown", key);
  return () => { document.removeEventListener("pointerdown", close); document.removeEventListener("keydown", key); };
 }, [open]);
 const items=[
  {label:"Negrito (Ctrl+B)",Icon:Bold,active:editor.isActive("bold"),run:()=>editor.chain().focus().toggleBold().run()},
  {label:"Itálico (Ctrl+I)",Icon:Italic,active:editor.isActive("italic"),run:()=>editor.chain().focus().toggleItalic().run()},
  {label:"Sublinhado (Ctrl+U)",Icon:Underline,active:editor.isActive("underline"),run:()=>editor.chain().focus().toggleUnderline().run()},
  {label:"Link",Icon:Link,active:editor.isActive("link"),run:onLink},
  ...(!compact?[
   {label:"Título 1",Icon:Heading1,active:editor.isActive("heading",{level:1}),run:()=>editor.chain().focus().toggleHeading({level:1}).run()},
   {label:"Título 2",Icon:Heading2,active:editor.isActive("heading",{level:2}),run:()=>editor.chain().focus().toggleHeading({level:2}).run()},
   {label:"Título 3",Icon:Heading3,active:editor.isActive("heading",{level:3}),run:()=>editor.chain().focus().toggleHeading({level:3}).run()},
   {label:"Lista",Icon:List,active:editor.isActive("bulletList"),run:()=>editor.chain().focus().toggleBulletList().run()},
   {label:"Lista numerada",Icon:ListOrdered,active:editor.isActive("orderedList"),run:()=>editor.chain().focus().toggleOrderedList().run()},
   {label:"Citação",Icon:Quote,active:editor.isActive("blockquote"),run:()=>editor.chain().focus().toggleBlockquote().run()},
   {label:"Divisor",Icon:Minus,run:()=>editor.chain().focus().setHorizontalRule().run()},
   ...([{label:"Alinhar à esquerda",Icon:AlignLeft,align:"left"},{label:"Centralizar",Icon:AlignCenter,align:"center"},{label:"Alinhar à direita",Icon:AlignRight,align:"right"},{label:"Justificar",Icon:AlignJustify,align:"justify"}]).map(({label,Icon,align})=>({label,Icon,active:editor.isActive({textAlign:align}),run:()=>editor.chain().focus().setTextAlign(align).run()})),
   {label:"Inserir imagem",Icon:ImagePlus,run:onImage},
   {label:"Inserir tabela",Icon:Table2,run:()=>editor.chain().focus().insertTable({rows:3,cols:2,withHeaderRow:true}).run()},
   {label:"Caixa de destaque",Icon:Info,run:()=>editor.chain().focus().insertContent({type:"callout",content:[{type:"paragraph",content:[{type:"text",text:"Aviso importante"}]}]}).run()},
   {label:"Desfazer",Icon:Undo2,disabled:!editor.can().undo(),run:()=>editor.chain().focus().undo().run()},
   {label:"Refazer",Icon:Redo2,disabled:!editor.can().redo(),run:()=>editor.chain().focus().redo().run()},
  ]:[])
 ];
 const primary = items.filter((item, index) => index < 4 || item.label === "Lista");
 const secondary = items.filter(item => !primary.includes(item));
 const render = (item: typeof items[number], extra = false) => <button
  key={item.label} type="button" aria-label={item.label} title={item.label}
  aria-pressed={"active" in item ? item.active : undefined}
  disabled={"disabled" in item ? item.disabled : false}
  onMouseDown={event => event.preventDefault()}
  onClick={() => {
   item.run();
   if (extra) {
    if (popup.current?.contains(document.activeElement)) trigger.current?.focus();
    setOpen(false);
   }
  }}
  className={(extra ? "flex min-h-10 items-center gap-2 px-2 text-left text-xs " : "grid size-9 shrink-0 place-items-center ") + "rounded-lg focus-visible:outline-2 focus-visible:outline-app-brand disabled:opacity-40 " + ("active" in item && item.active ? "bg-app-brand-soft text-app-brand-ink" : "text-app-ink-muted hover:bg-app-surface-muted")}
 ><item.Icon className="size-4 shrink-0" aria-hidden="true" />{extra && <span>{item.label}</span>}</button>;
 return <div ref={root} role="toolbar" aria-label="Formatação do texto"
  onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
  className="relative flex flex-wrap items-center gap-1">
  {primary.map(item => render(item))}
  {secondary.length > 0 && <>
   <button ref={trigger} type="button" aria-label="Mais opções de formatação" aria-expanded={open} aria-controls={menuId}
    onMouseDown={event => event.preventDefault()} onClick={() => setOpen(value => !value)}
    className="grid size-9 shrink-0 place-items-center rounded-lg text-app-ink-muted hover:bg-app-surface-muted focus-visible:outline-2 focus-visible:outline-app-brand">
    <MoreHorizontal className="size-5" aria-hidden="true" />
   </button>
   {open && <div ref={popup} id={menuId} role="group" aria-label="Mais opções"
    className="absolute left-0 top-full z-30 mt-2 grid w-[min(19rem,100%)] min-w-0 grid-cols-2 gap-1 rounded-xl border border-app-line bg-app-surface p-2 shadow-app-lg sm:left-auto sm:right-0 sm:w-72">
    {secondary.map(item => render(item, true))}
   </div>}
  </>}
 </div>;
}
