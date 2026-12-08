"use client";
import type { Editor } from "@tiptap/react";
import { Bold,Italic,Underline,Heading1,Heading2,Heading3,List,ListOrdered,Quote,Minus,Link,AlignLeft,AlignCenter,AlignRight,AlignJustify,Undo2,Redo2,ImagePlus,Table2,Info } from "lucide-react";

export function EditorToolbar({editor,onLink,onImage,compact=false}:{editor:Editor;onLink:()=>void;onImage:()=>void;compact?:boolean}){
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
 return <div role="toolbar" aria-label="Formatação do texto" className="flex flex-wrap gap-1">{items.map(item=><button key={item.label} type="button" aria-label={item.label} title={item.label} aria-pressed={"active" in item?item.active:undefined} disabled={"disabled" in item?item.disabled:false} onMouseDown={e=>e.preventDefault()} onClick={item.run} className={"grid size-9 place-items-center rounded-lg focus-visible:outline-2 focus-visible:outline-app-brand disabled:opacity-40 "+("active" in item&&item.active?"bg-app-brand-soft text-app-brand-ink":"text-app-ink-muted hover:bg-app-surface-muted")}><item.Icon className="size-4" aria-hidden="true"/></button>)}</div>;
}
