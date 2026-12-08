"use client";
import type { Editor } from "@tiptap/react";
export const slashItems=[
 {label:"Título 1",keywords:"titulo heading h1",apply:(e:Editor)=>e.chain().focus().setHeading({level:1}).run()},
 {label:"Título 2",keywords:"titulo heading h2",apply:(e:Editor)=>e.chain().focus().setHeading({level:2}).run()},
 {label:"Título 3",keywords:"titulo heading h3",apply:(e:Editor)=>e.chain().focus().setHeading({level:3}).run()},
 {label:"Lista",keywords:"lista bullet",apply:(e:Editor)=>e.chain().focus().toggleBulletList().run()},
 {label:"Lista numerada",keywords:"lista numeros",apply:(e:Editor)=>e.chain().focus().toggleOrderedList().run()},
 {label:"Citação",keywords:"citacao quote",apply:(e:Editor)=>e.chain().focus().toggleBlockquote().run()},
 {label:"Divisor",keywords:"divisor linha",apply:(e:Editor)=>e.chain().focus().setHorizontalRule().run()},
 {label:"Imagem",keywords:"imagem foto",apply:(_e:Editor,onImage:()=>void)=>onImage()},
 {label:"Tabela",keywords:"tabela table",apply:(e:Editor)=>e.chain().focus().insertTable({rows:3,cols:2,withHeaderRow:true}).run()},
 {label:"Aviso / destaque",keywords:"aviso destaque dress code",apply:(e:Editor)=>e.chain().focus().insertContent({type:"callout",content:[{type:"paragraph",content:[{type:"text",text:"Aviso importante"}]}]}).run()},
 {label:"Informações do evento",keywords:"local horario estacionamento",apply:(e:Editor)=>e.chain().focus().insertContent({type:"infoBlock",content:[{type:"paragraph",content:[{type:"text",text:"Local, horário e orientações"}]}]}).run()},
 {label:"Botão de ação",keywords:"botao link confirmar",apply:(e:Editor)=>e.chain().focus().insertContent({type:"actionButton",attrs:{label:"Confirmar presença",href:"#invitation-rsvp-title"}}).run()},
];
export function matchingSlashItems(query:string){const normalized=query.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();return slashItems.filter(i=>i.keywords.includes(normalized)||i.label.toLowerCase().includes(query.toLowerCase()));}
export function SlashMenu({query,active,onSelect}:{query:string;active:number;onSelect:(index:number)=>void}){
 const items=matchingSlashItems(query);return <div role="listbox" aria-label="Inserir bloco" className="max-h-52 overflow-auto rounded-xl border border-app-line bg-app-surface p-2 shadow-app-lg">{items.length?items.map((item,i)=><button key={item.label} type="button" role="option" aria-selected={i===active} className={"block w-full rounded-lg px-3 py-2 text-left text-sm "+(i===active?"bg-app-brand-soft text-app-brand-ink":"hover:bg-app-surface-muted")} onMouseDown={e=>e.preventDefault()} onClick={()=>onSelect(i)}>{item.label}</button>):<p className="p-2 text-sm text-app-ink-muted">Nenhum bloco encontrado.</p>}</div>;
}
