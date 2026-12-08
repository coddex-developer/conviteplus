import {createElement,Fragment,type ReactNode,type CSSProperties} from "react";
import {validateRichDocument,type RichNode} from "@/lib/rich-text/document";

/** Safe declarative renderer for public invitations and interactive client previews.
 * Untrusted HTML is never inserted; JSON is validated and tags/attributes are fixed. */
export function RichTextRenderer({value,fallback="",className=""}:{value?:unknown;fallback?:string;className?:string}){
 const doc=validateRichDocument(value);
 if(!doc)return <div className={"cp-rich-content whitespace-pre-wrap break-words "+className}>{fallback}</div>;
 function node(n:RichNode,key:string):ReactNode{
  const children=(n.content??[]).map((child,i)=>node(child,key+"-"+i));
  if(n.type==="text"){
   let text:ReactNode=n.text??"";
   for(const mark of n.marks??[]){
    if(mark.type==="link"){const href=String(mark.attrs?.href??"");text=<a href={href} {...(href.startsWith("#")?{}:{target:"_blank",rel:"noopener noreferrer"})}>{text}</a>;}
    else{const tag=({bold:"strong",italic:"em",underline:"u",strike:"s",code:"code"} as Record<string,string>)[mark.type];if(tag)text=createElement(tag,null,text);}
   }return <Fragment key={key}>{text}</Fragment>;
  }
  const a=n.attrs??{},align=a.textAlign;
  const style:CSSProperties|undefined=align==="left"||align==="right"||align==="center"||align==="justify"?{textAlign:align}:undefined;
  switch(n.type){
   case "paragraph":return <p key={key} style={style}>{children.length?children:<br/>}</p>;
   case "heading":return createElement("h"+String(a.level??2),{key,style},children);
   case "blockquote":return <blockquote key={key}>{children}</blockquote>;
   case "bulletList":return <ul key={key}>{children}</ul>;
   case "orderedList":return <ol key={key} start={Number(a.start??1)}>{children}</ol>;
   case "listItem":return <li key={key}>{children}</li>;
   case "horizontalRule":return <hr key={key}/>;
   case "hardBreak":return <br key={key}/>;
   case "codeBlock":return <pre key={key}><code>{children}</code></pre>;
   case "callout":case "infoBlock":return <aside key={key} data-cp-block={n.type} aria-label={n.type==="callout"?"Aviso importante":"Informações do evento"}>{children}</aside>;
   case "actionButton":{const href=String(a.href);return <a key={key} href={href} data-cp-action="true" {...(href.startsWith("#")?{}:{target:"_blank",rel:"noopener noreferrer"})}>{String(a.label)}</a>;}
   case "image":return <figure key={key}><img src={String(a.src)} alt={String(a.alt??"")} width={Number(a.width??640)} loading="lazy" referrerPolicy="no-referrer"/>{Boolean(a.title)&&<figcaption>{String(a.title)}</figcaption>}</figure>;
   case "table":return <div key={key} className="overflow-x-auto"><table><tbody>{children}</tbody></table></div>;
   case "tableRow":return <tr key={key}>{children}</tr>;
   case "tableHeader":return <th key={key} colSpan={Number(a.colspan??1)} rowSpan={Number(a.rowspan??1)}>{children}</th>;
   case "tableCell":return <td key={key} colSpan={Number(a.colspan??1)} rowSpan={Number(a.rowspan??1)}>{children}</td>;
   default:return <Fragment key={key}>{children}</Fragment>;
  }
 }
 return <div className={"cp-rich-content prose max-w-none "+className}>{doc.content.map((n,i)=>node(n,String(i)))}</div>;
}
