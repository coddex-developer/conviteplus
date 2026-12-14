import ReactMarkdown, { type Components } from "react-markdown";
import Image from "next/image";
import { Children, isValidElement, type ReactNode } from "react";
import { planInlineFormatting } from "@/lib/billing/plan-markdown";
import { safeRichImage } from "@/lib/rich-text/document";
import { normalizeHelp } from "@/lib/help-search";
import { splitHelpMarkdown } from "@/lib/help-markdown-format";

// The renderer never enables raw HTML. Restrict images to the application's
// already-validated image provider and local documentation assets.
export function helpImageUrl(value:unknown):string|null{
 if(typeof value!=="string")return null;
 if(/^\/images\/help\/[a-zA-Z0-9_-]+\.(?:png|jpe?g|webp|avif)$/.test(value))return value;
 return safeRichImage(value);
}
function textOf(children:ReactNode):string{
 return Children.toArray(children).map(c=>typeof c==="string"||typeof c==="number"?String(c):isValidElement<{children?:ReactNode}>(c)?textOf(c.props.children):"").join("");
}
function headingId(text:string){return "sec-"+(normalizeHelp(text).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,90)||"topico");}
export function helpHeadings(content:string){
 const used=new Map<string,number>();let fence=false;
 return content.split(/\r?\n/).flatMap(line=>{
   if(/^\s*(?:```|~~~)/.test(line)){fence=!fence;return [];}
   const m=!fence&&line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
   if(!m)return [];
   const title=m[2].replace(/\[([^\]]+)\]\([^)]+\)/g,"$1").replace(/[*_`~+]/g,"").trim(),base=headingId(title);
   const n=(used.get(base)??0)+1;used.set(base,n);return [{title,id:n===1?base:base+"-"+n}];
 });
}
export function HelpMarkdown({content,showContents=false}:{content:string;showContents?:boolean}){
 const headings=helpHeadings(content),used=new Map<string,number>();
 const idFor=(children:ReactNode)=>{const base=headingId(textOf(children)),n=(used.get(base)??0)+1;used.set(base,n);return n===1?base:base+"-"+n;};
 const components:Components={
  h1:({children})=><h2 id={idFor(children)} className="scroll-mt-24 font-heading text-xl font-bold sm:text-2xl">{children}</h2>,
  h2:({children})=><h2 id={idFor(children)} className="scroll-mt-24 font-heading text-xl font-bold sm:text-2xl">{children}</h2>,
  h3:({children})=><h3 id={idFor(children)} className="scroll-mt-24 font-heading text-lg font-semibold">{children}</h3>,
  h4:({children})=><h4 id={idFor(children)} className="scroll-mt-24 font-semibold">{children}</h4>,
  h5:({children})=><h5 id={idFor(children)} className="scroll-mt-24 font-semibold">{children}</h5>,
  h6:({children})=><h6 id={idFor(children)} className="scroll-mt-24 font-semibold">{children}</h6>,
  p:({children})=><p className="whitespace-pre-wrap">{children}</p>,
  a:({children,href})=>{const internal=href?.startsWith("/")&&!href.startsWith("//")&&!href.includes("\\")||href?.startsWith("#");const safe=internal||Boolean(href&&/^https?:\/\//i.test(href));return safe?<a href={href} className="break-words font-medium text-app-brand-ink underline underline-offset-4" {...(internal?{}:{target:"_blank",rel:"noopener noreferrer"})}>{children}</a>:<span>{children}</span>;},
  blockquote:({children})=><blockquote className="space-y-2 rounded-r-lg border-l-4 border-app-brand/50 bg-app-brand-soft p-3 text-app-ink">{children}</blockquote>,
  ul:({children})=><ul className="list-disc space-y-2 pl-5">{children}</ul>,
  ol:({children,start})=><ol start={start} className="list-decimal space-y-2 pl-5">{children}</ol>,
  pre:({children})=><pre className="max-w-full overflow-x-auto whitespace-pre-wrap break-words rounded-lg bg-app-surface-muted p-3 text-sm">{children}</pre>,
  code:({children})=><code className="break-words rounded bg-app-surface-muted px-1 font-mono text-sm">{children}</code>,
  img:({src,alt})=>{const safe=helpImageUrl(src);return safe?<span className="my-3 block"><Image src={safe} alt={alt??""} width={1200} height={800} unoptimized className="h-auto max-h-[540px] w-auto max-w-full rounded-xl border border-app-line object-contain"/>{alt&&<span className="mt-1 block text-xs text-app-ink-muted">{alt}</span>}</span>:<span>{alt}</span>;},
  hr:()=> <hr className="border-app-line"/>,
 };
 return <div className="min-w-0 space-y-5">{showContents&&headings.length>1&&<details className="rounded-app-lg border border-app-line bg-app-surface-muted p-4" open><summary className="cursor-pointer text-sm font-semibold">Neste artigo</summary><nav aria-label="Sumário" className="mt-3 space-y-2">{headings.map(h=><a key={h.id} href={"#"+h.id} className="block text-sm text-app-brand-ink underline-offset-4 hover:underline">{h.title}</a>)}</nav></details>}<div className="min-w-0 space-y-5 break-words text-base leading-7 text-app-ink">{splitHelpMarkdown(content).map((block,i)=>block.kind==="markdown"?<ReactMarkdown key={i} skipHtml components={components} rehypePlugins={[planInlineFormatting]}>{block.text}</ReactMarkdown>:<div key={i} role="region" aria-label="Tabela do artigo" tabIndex={0} className="max-w-full overflow-x-auto rounded-lg border border-app-line"><table className="w-full border-collapse text-left text-sm"><thead className="bg-app-surface-muted"><tr>{block.headers.map((cell,j)=><th key={j} scope="col" className="border-b border-app-line px-3 py-2 font-semibold"><ReactMarkdown skipHtml components={components} rehypePlugins={[planInlineFormatting]}>{cell}</ReactMarkdown></th>)}</tr></thead><tbody>{block.rows.map((row,j)=><tr key={j} className="border-b border-app-line last:border-0">{row.map((cell,k)=><td key={k} className="px-3 py-2 align-top"><ReactMarkdown skipHtml components={components} rehypePlugins={[planInlineFormatting]}>{cell}</ReactMarkdown></td>)}</tr>)}</tbody></table></div>)}</div></div>;
}
