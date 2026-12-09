import { z } from "zod";

export type RichMark = {type:string;attrs?:Record<string,unknown>};
export type RichNode = {type:string;text?:string;attrs?:Record<string,unknown>;marks?:RichMark[];content?:RichNode[]};
export type RichDocument = RichNode & {type:"doc";content:RichNode[]};
export const RICH_TEXT_LIMIT=10000;
const MAX_NODES=1500,MAX_DEPTH=16,MAX_BYTES=100000;
const blockTypes=new Set(["paragraph","heading","blockquote","bulletList","orderedList","horizontalRule","image","table","callout","infoBlock","actionButton","codeBlock"]);
const inlineTypes=new Set(["text","hardBreak"]);
const markTypes=new Set(["bold","italic","underline","strike","code","link"]);
const alignments=new Set(["left","center","right","justify"]);
const object=(v:unknown):v is Record<string,unknown>=>Boolean(v&&typeof v==="object"&&!Array.isArray(v));
const str=(v:unknown,max:number)=>typeof v==="string"?v.slice(0,max):"";
const integer=(v:unknown,min:number,max:number,fallback:number)=>typeof v==="number"&&Number.isInteger(v)&&v>=min&&v<=max?v:fallback;
export function safeRichLink(value:unknown):string|null{
 if(typeof value!=="string"||value.length>2048||/[\u0000-\u0020\u007f]/.test(value))return null;
 if(value==="#invitation-rsvp-title"||value==="#ticket-purchase")return value;
 try{const url=new URL(value);return ["https:","http:","mailto:","tel:"].includes(url.protocol)&&!url.username&&!url.password?url.href:null;}catch{return null;}
}
export function safeRichImage(value:unknown):string|null{
 if(typeof value!=="string"||value.length>2048||/[\u0000-\u0020\u007f]/.test(value))return null;
 try{
  const u=new URL(value);
  if(u.protocol!=="https:"||u.hostname!=="res.cloudinary.com"||u.username||u.password||u.port||u.search||u.hash||u.pathname.includes("%"))return null;
  const path=u.pathname.match(/^\/[a-zA-Z0-9_-]+\/image\/upload\/(.+)\.(?:jpe?g|png|webp|gif|avif)$/i);
  if(!path||path[1].split("/").some(segment=>!segment||segment==="."||segment===".."||!/^[a-zA-Z0-9_,.:-]+$/.test(segment)||segment.split(",").some(token=>(/^f_/i.test(token)&&!/^f_(?:auto|jpg|jpeg|png|webp|gif|avif)$/i.test(token))||/^(?:l|u)_fetch:/i.test(token))))return null;
  return u.href;
 }catch{return null;}
}
export function emptyRichDocument():RichDocument{return {type:"doc",content:[{type:"paragraph"}]};}
export function plainToRichText(value:string):RichDocument{return {type:"doc",content:value.slice(0,RICH_TEXT_LIMIT).split(/\r?\n/).map(text=>({type:"paragraph",...(text?{content:[{type:"text",text}]}:{})}))};}
export function richTextToPlain(value:unknown):string{
 const doc=validateRichDocument(value);if(!doc)return "";
 function read(n:RichNode):string{
  if(n.type==="text")return n.text??"";
  if(n.type==="hardBreak")return "\n";
  if(n.type==="image")return [n.attrs?.alt,n.attrs?.title].filter(Boolean).join(" — ");
  if(n.type==="actionButton")return String(n.attrs?.label??"");
  const children=(n.content??[]).map(read);
  return ["doc","bulletList","orderedList","listItem","blockquote","table","tableCell","tableHeader","callout","infoBlock"].includes(n.type)?children.join("\n"):n.type==="tableRow"?children.join(" | "):children.join("");
 }
 return read(doc).trim();
}
export function validateRichDocument(value:unknown,limit=RICH_TEXT_LIMIT):RichDocument|null{
 let nodes=0,chars=0,images=0;try{if(new TextEncoder().encode(JSON.stringify(value)??"").length>MAX_BYTES)return null;}catch{return null;}
 function clean(v:unknown,depth:number,allowed:Set<string>):RichNode{
  if(!object(v)||depth>MAX_DEPTH||++nodes>MAX_NODES||typeof v.type!=="string"||!allowed.has(v.type))throw Error("node");
  const type=v.type,a=object(v.attrs)?v.attrs:{},n:RichNode={type};let children:Set<string>|null=null;
  if(type==="text"){if(typeof v.text!=="string"||!v.text)throw Error("text");chars+=v.text.length;n.text=v.text;
   if(Array.isArray(v.marks))n.marks=v.marks.map(m=>{if(!object(m)||typeof m.type!=="string"||!markTypes.has(m.type))throw Error("mark");if(m.type==="link"){const href=safeRichLink(object(m.attrs)?m.attrs.href:null);if(!href)throw Error("link");return {type:"link",attrs:{href,...(href.startsWith("#")?{target:null,rel:null}:{target:"_blank",rel:"noopener noreferrer"})}};}return {type:m.type};});
  }else if(type==="doc"||["blockquote","callout","infoBlock"].includes(type))children=blockTypes;
  else if(["paragraph","heading","codeBlock"].includes(type)){children=inlineTypes;const attrs:Record<string,unknown>={};if(type==="heading")attrs.level=integer(a.level,1,3,2);if(typeof a.textAlign==="string"&&alignments.has(a.textAlign))attrs.textAlign=a.textAlign;if(Object.keys(attrs).length)n.attrs=attrs;}
  else if(type==="bulletList"||type==="orderedList"){children=new Set(["listItem"]);if(type==="orderedList")n.attrs={start:integer(a.start,1,10000,1)};}
  else if(type==="listItem")children=blockTypes;
  else if(type==="table")children=new Set(["tableRow"]);
  else if(type==="tableRow")children=new Set(["tableCell","tableHeader"]);
  else if(type==="tableCell"||type==="tableHeader"){children=blockTypes;n.attrs={colspan:integer(a.colspan,1,10,1),rowspan:integer(a.rowspan,1,20,1),colwidth:null};}
  else if(type==="image"){const src=safeRichImage(a.src);if(!src||++images>20)throw Error("image");const alt=str(a.alt,240),title=str(a.title,240);chars+=alt.length+title.length;n.attrs={src,alt,title,width:integer(a.width,80,1200,640),height:null};}
  else if(type==="actionButton"){const href=safeRichLink(a.href),label=str(a.label,100);if(!href||!label.trim())throw Error("action");chars+=label.length;n.attrs={href,label};}
  if(children){if(v.content!==undefined&&!Array.isArray(v.content))throw Error("content");n.content=(Array.isArray(v.content)?v.content:[]).map(c=>clean(c,depth+1,children!));if(!n.content.length&&!["paragraph","heading","codeBlock"].includes(type))throw Error("empty");if(type==="listItem"&&n.content[0]?.type!=="paragraph")throw Error("list");}
  else if(Array.isArray(v.content)&&v.content.length)throw Error("leaf");
  if(chars>limit)throw Error("limit");return n;
 }
 try{return clean(value,0,new Set(["doc"])) as RichDocument;}catch{return null;}
}
export const richDocumentSchema=z.custom<RichDocument>(v=>validateRichDocument(v)!==null,{message:"Conteúdo rico inválido ou acima do limite."}).transform(v=>validateRichDocument(v)!);
export function richDocumentFromLegacy(value:unknown,fallback:string):RichDocument{return validateRichDocument(value)??plainToRichText(fallback);}
