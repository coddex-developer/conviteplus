import { Node, mergeAttributes } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import TextAlign from "@tiptap/extension-text-align";
import { TableKit } from "@tiptap/extension-table";
import { safeRichLink } from "@/lib/rich-text/document";

function specialBlock(name:string,label:string){
 return Node.create({name,group:"block",content:"block+",defining:true,
  parseHTML(){return [{tag:'aside[data-cp-block="'+name+'"]'}];},
  renderHTML({HTMLAttributes}){return ["aside",mergeAttributes(HTMLAttributes,{"data-cp-block":name,"aria-label":label}),0];}
 });
}
const ActionButton=Node.create({
 name:"actionButton",group:"block",atom:true,selectable:true,
 addAttributes(){return {href:{default:"#invitation-rsvp-title",parseHTML:el=>el.getAttribute("href")},label:{default:"Confirmar presença",parseHTML:el=>el.textContent??""}};},
 parseHTML(){return [{tag:"a[data-cp-action]"}];},
 renderHTML({node}){return ["a",{"data-cp-action":"true",href:safeRichLink(node.attrs.href)??"#invitation-rsvp-title",...(String(node.attrs.href).startsWith("#")?{}:{target:"_blank",rel:"noopener noreferrer"})},String(node.attrs.label)];}
});
const CaptionImage=Image.extend({
 addAttributes(){return {...this.parent?.(),title:{default:"",parseHTML:el=>el.getAttribute("title")}};}
});
const RenderedImage=CaptionImage.extend({renderHTML({HTMLAttributes}){const attrs=mergeAttributes(this.options.HTMLAttributes,HTMLAttributes);return attrs.title?["figure",["img",attrs],["figcaption",String(attrs.title)]]:["img",attrs];}});
export function richTextExtensions(render=false){
 return [
  StarterKit.configure({heading:{levels:[1,2,3]},link:{openOnClick:false,HTMLAttributes:{target:"_blank",rel:"noopener noreferrer"},isAllowedUri:url=>Boolean(safeRichLink(url))}}),
  TextAlign.configure({types:["heading","paragraph"]}),
  (render?RenderedImage:CaptionImage).configure({allowBase64:false,resize:{enabled:!render,minWidth:80,minHeight:50,alwaysPreserveAspectRatio:true}}),
  TableKit.configure({table:{resizable:false}}),specialBlock("callout","Aviso importante"),specialBlock("infoBlock","Informações do evento"),ActionButton,
 ];
}
