// Lexical inventory; missing direct signals are not confirmed defects.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {walk} from './audit-ui.mjs';
const root=resolve(process.argv[2]??process.cwd());
const files=(await walk(root)).filter(p=>/^app\/(?:.*\/)?page\.tsx$/.test(p));
const yes=b=>b?'sim':'não direto';
const rows=[];
for(const path of files){
 const s=await readFile(join(root,path),'utf8');
 const route='/'+path.replace(/^app\//,'').replace(/page\.tsx$/,'').split('/').filter(p=>p&&!/^\(.+\)$/.test(p)).join('/');
 const area=['admin','organizador','convidado'].includes(route.split('/')[1])?route.split('/')[1]:'público';
 const header=/\bPageHeader\b/.test(s),loading=/\b(?:Suspense|PageSpinner|Skeleton)\b/.test(s),empty=/\bEmptyState\b/.test(s),error=/\b(?:ErrorState|ErrorBoundary)\b/.test(s),confirm=/\bConfirmDialog\b/.test(s),raw=/<(?:button|input|select|textarea)\b/.test(s),legacy=/premium-/.test(s);
 const pagination=/\.skip\s*\(/.test(s)?'offset':/\bcursor\b/.test(s)?'cursor (sinal)':'não direta';
 const table=/\bDataTable\b/.test(s)?'DataTable':/<(?:table|Table)\b/.test(s)?'tabela':'não direta';
 const review=[!header&&'header',!loading&&'loading',!empty&&'vazio',!error&&'erro',raw&&'controles crus',legacy&&'legado'].filter(Boolean).join(', ');
 rows.push('| '+[route,area,'revisar',yes(header),[loading,empty,error].map(yes).join('/'),pagination,table,yes(confirm),yes(raw),yes(legacy),review||'revisar'].join(' | ')+' |');
}
await mkdir(join(root,'docs/telas'),{recursive:true});
await writeFile(join(root,'docs/telas/inventario-gerado.md'),['# Inventário estático ('+rows.length+' páginas)','','A análise direta não contempla componentes filhos ou layouts. Arquétipos e desvios exigem revisão manual.','','| Rota | Painel | Arquétipo | Header | Loading/vazio/erro | Paginação | Tabela | Confirmação | HTML cru | Legado | Revisar |','|---|---|---|---|---|---|---|---|---|---|---|',...rows,''].join('\n'));
console.log(rows.length+' páginas inventariadas.');
