import { generateHTML } from "@tiptap/html";
import sanitizeHtml from "sanitize-html";
import { richTextExtensions } from "./extensions";
import { validateRichDocument } from "@/lib/rich-text/document";

export function renderRichHTML(value:unknown):string{
 const doc=validateRichDocument(value);if(!doc)return "";
 try{return sanitizeHtml(generateHTML(doc,richTextExtensions(true)),{
  allowedTags:["p","h1","h2","h3","strong","em","u","s","code","pre","blockquote","ul","ol","li","hr","br","a","img","table","tbody","thead","tr","th","td","aside","div","colgroup","col","figure","figcaption"],
  allowedAttributes:{a:["href","target","rel","data-cp-action"],img:["src","alt","title","width","height"],p:["style"],h1:["style"],h2:["style"],h3:["style"],aside:["data-cp-block","aria-label"],ol:["start"],td:["colspan","rowspan"],th:["colspan","rowspan"]},
  allowedSchemes:["https","http","mailto","tel"],allowedSchemesByTag:{img:["https"]},allowProtocolRelative:false,
  allowedStyles:{"*":{"text-align":[/^(left|center|right|justify)$/]}}
 });}catch{return "";}
}
export function RichTextRenderer({value,fallback="",className=""}:{value?:unknown;fallback?:string;className?:string}){
 const html=renderRichHTML(value);
 return html?<div className={"cp-rich-content prose max-w-none "+className} dangerouslySetInnerHTML={{__html:html}}/>:<div className={"cp-rich-content whitespace-pre-wrap break-words "+className}>{fallback}</div>;
}
