import {renderRichHTML} from "@/lib/rich-text/html";
import {RichTextRenderer} from "./rich-text-renderer";
export function RichTextHtmlRenderer({value,fallback="",className=""}:{value?:unknown;fallback?:string;className?:string}){
 const html=renderRichHTML(value);
 return html?<div className={"cp-rich-content prose max-w-none "+className} dangerouslySetInnerHTML={{__html:html}}/>:<RichTextRenderer value={value} fallback={fallback} className={className}/>;
}
