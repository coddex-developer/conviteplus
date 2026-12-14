// Basic pipe tables (with optional leading/trailing pipes), outside fenced code.
// Keep Markdown as the persisted source; never generate executable HTML.
export type HelpMarkdownBlock={kind:"markdown";text:string}|{kind:"table";headers:string[];rows:string[][]};
function cells(line:string){
 const trimmed=line.trim().replace(/^\|/,"").replace(/(?<!\\)\|$/,"");
 return trimmed.split(/(?<!\\)\|/).map(cell=>cell.trim().replace(/\\\|/g,"|"));
}
export function splitHelpMarkdown(text:string):HelpMarkdownBlock[]{
 const lines=text.split(/\r?\n/),blocks:HelpMarkdownBlock[]=[];
 let buffer:string[]=[],fence="";
 function flush(){if(buffer.length){blocks.push({kind:"markdown",text:buffer.join("\n")});buffer=[];}}
 for(let i=0;i<lines.length;i++){
  const line=lines[i],marker=line.match(/^ {0,3}(`{3,}|~{3,})/);
  if(marker){const key=marker[1][0];if(!fence)fence=key;else if(fence===key)fence="";buffer.push(line);continue;}
  const next=lines[i+1]??"",head=cells(line),divider=cells(next);
  if(!fence&&line.includes("|")&&next.includes("|")&&head.length>=2&&head.length<=12&&head.length===divider.length&&divider.every(c=>/^:?-{3,}:?$/.test(c))){
   flush();i++;const rows:string[][]=[];
   while(i+1<lines.length&&lines[i+1].includes("|")&&rows.length<100){const row=cells(lines[i+1]);if(row.length!==head.length)break;rows.push(row);i++;}
   blocks.push({kind:"table",headers:head,rows});continue;
  }
  buffer.push(line);
 }
 flush();return blocks;
}
