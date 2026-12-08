// Read-only static source audit; generated files and secrets are excluded.
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, join, relative, dirname, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const ignored = new Set(['.git','node_modules','.next','.vercel','coverage','dist','build','playwright-report','test-results']);
const count = (s,re) => [...s.matchAll(re)].length;
const lines = s => s ? s.replace(/\r?\n$/, '').split(/\r?\n/).length : 0;
export async function walk(root, dir=root) {
  const files=[];
  for (const e of await readdir(dir,{withFileTypes:true})) {
    if(ignored.has(e.name)||e.name.startsWith('.env')||e.isSymbolicLink()) continue;
    const p=join(dir,e.name);
    if(e.isDirectory()) files.push(...await walk(root,p));
    else if(e.isFile()) files.push(relative(root,p).split(sep).join('/'));
  }
  return files.sort();
}
async function cssSources(root, files) {
  // The inventory excludes links, generated directories and secrets. Imports
  // must resolve to a literal relative CSS path already present in that inventory.
  const allowed = new Set(files.filter(path => path.endsWith('.css')));
  const sources = new Map();
  async function visit(path) {
    if (!allowed.has(path) || sources.has(path)) return;
    const source = await readFile(join(root, path), 'utf8');
    sources.set(path, source);
    const uncommented = source.replace(/\/\*[\s\S]*?\*\//g, comment => comment.replace(/[^\r\n]/g, ' '));
    const imports = /^\s*@import\s+(?:["']([^"']+)["']|url\(\s*["']([^"']+)["']\s*\))[^;]*;/gm;
    for (const match of uncommented.matchAll(imports)) {
      const specifier = match[1] ?? match[2];
      if (!/^\.{1,2}\/[\w./-]+\.css$/.test(specifier)) continue;
      const imported = relative(root, resolve(root, dirname(path), specifier)).split(sep).join('/');
      await visit(imported);
    }
  }
  await visit('app/globals.css');
  return sources;
}
export async function audit(root) {
  root=resolve(root);
  const files=await walk(root);
  if(!files.includes('package.json')||!files.includes('app/globals.css')) throw new Error('Expected ConvitePlus repository root');
  const tsx=files.filter(p=>/^(app|components)\/.*\.tsx$/.test(p));
  const sources=new Map(await Promise.all(tsx.map(async p=>[p,await readFile(join(root,p),'utf8')])));
  const styles=await cssSources(root,files);
  const css=[...styles.values()].join('\n');
  const layout=sources.get('app/layout.tsx')??'';
  const outside=tsx.filter(p=>!p.startsWith('components/ui/'));
  const pages=tsx.filter(p=>/^app\/(?:.*\/)?page\.tsx$/.test(p));
  const panelPages=pages.filter(p=>/^app\/(admin|organizador|convidado)\//.test(p));
  const has=(ps,re)=>ps.filter(p=>re.test(sources.get(p))).length;
  const hits=(ps,re)=>ps.reduce((n,p)=>n+count(sources.get(p),re),0);
  const conventions=n=>tsx.filter(p=>p.startsWith('app/')&&p.endsWith('/'+n+'.tsx')).length;
  const fonts=[...layout.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/g)].flatMap(m=>m[1].split(',').map(s=>s.trim()).filter(Boolean));
  let commit=null;
  try{commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();}catch{}
  return {schemaVersion:2,commit,method:'Static lexical signals, not runtime or security verification',metrics:{
    tsxFiles:tsx.length,apiRoutes:files.filter(p=>/^app\/api\/(?:.*\/)?route\.ts$/.test(p)).length,
    globalCssEntrypointLines:lines(styles.get('app/globals.css')),
    globalCssLines:[...styles.values()].reduce((total,source)=>total+lines(source),0),
    globalCssSources:[...styles].map(([path,source])=>({path,lines:lines(source)})),
    darkBlocks:[...styles].flatMap(([path,source])=>source.split(/\r?\n/).flatMap((s,i)=>/^\s*(?:html)?\.dark\s*\{/.test(s)?[{path,line:i+1}]:[])),
    designSystems:{appTokens:/--app-[\w-]+\s*:/.test(css),shadcn:/--primary\s*:/.test(css),premiumFiles:has(tsx,/\bpremium-[\w-]+/)},
    rawButtonFiles:has(outside,/<button\b/),rawInputFiles:has(outside,/<input\b/),rawSelectFiles:has(outside,/<select\b/),rawTextareaFiles:has(outside,/<textarea\b/),
    buttonComponentFiles:has(outside,/<Button\b/),fieldImportFiles:has(outside,/['"][^'"\n]*\/ui\/field['"]/),
    windowConfirmOccurrences:hits(tsx,/\bwindow\.confirm\s*\(/g),handBorderOccurrences:hits(tsx,/\brounded-lg\s+border\b/g),
    appLineBorderOccurrences:hits(tsx,/\bborder-app-line\b/g),offTokenBackgroundOccurrences:hits(tsx,/\bbg-(?:violet|slate|red)-\d+\b/g),
    hexColorOccurrences:hits(tsx,/#(?:[\da-fA-F]{8}|[\da-fA-F]{6}|[\da-fA-F]{4}|[\da-fA-F]{3})(?![\da-fA-F])/g),
    pages:pages.length,panelPages:panelPages.length,pagesWithDirectPageHeader:has(panelPages,/\bPageHeader\b/),pagesWithoutDirectPageHeader:panelPages.length-has(panelPages,/\bPageHeader\b/),
    pagesByArea:Object.fromEntries(['admin','organizador','convidado','publico'].map(a=>[a,a==='publico'?pages.length-panelPages.length:pages.filter(p=>p.startsWith('app/'+a+'/')).length])),
    rootFontImports:fonts,lucideFiles:has(tsx,/['"]lucide-react['"]/),hugeiconsFiles:has(tsx,/['"]@hugeicons\//),
    loadingFiles:conventions('loading'),errorFiles:conventions('error'),notFoundFiles:conventions('not-found'),globalErrorFiles:conventions('global-error'),layouts:conventions('layout'),
    eventDetailLayout:files.some(p=>/^app\/organizador\/(?:\([^/]+\)\/)?eventos\/\[id\]\/layout\.tsx$/.test(p)),
    themeToggleSignals:tsx.filter(p=>/\b(?:setTheme|ThemeToggle|ThemeProvider)\b/.test(sources.get(p))),
    skipLinkSignals:tsx.filter(p=>/skip[- ]link|pular para o conte[úu]do|skip to (?:main )?content/i.test(sources.get(p))),
    manifestFiles:files.filter(p=>/^(?:app|public)\/manifest\.(?:ts|js|json|webmanifest)$/.test(p)),
    proxyFiles:files.filter(p=>/^(?:src\/)?(?:proxy|middleware)\.(?:ts|js)$/.test(p)),
    modelFiles:files.filter(p=>/^models\/.*\.ts$/.test(p)).length,
    nodeTestFiles:files.filter(p=>/^tests\/.*\.test\.mjs$/.test(p)).length,
    playwrightSpecs:files.filter(p=>/^tests\/.*\.spec\.[jt]sx?$/.test(p)).length,
    largestTsx:[...sources].map(([path,s])=>({path,lines:lines(s)})).sort((a,b)=>b.lines-a.lines||a.path.localeCompare(b.path)).slice(0,15)
  },manualReview:['Inherited UI and invite-scope exceptions','Authorization and payment invariants','Visual, accessibility and performance measurements']};
}
async function main(){
  const root=resolve(process.argv[2]??process.cwd());
  const output=process.argv[3]??'docs/audit/baseline-generated.json';
  if(!/^docs\/audit\/[\w.-]+\.json$/.test(output)) throw new Error('Output must be under docs/audit/');
  const result=await audit(root);
  await mkdir(join(root,'docs/audit'),{recursive:true});
  await writeFile(join(root,output),JSON.stringify(result,null,2)+'\n');
  console.log('Audit saved: '+output);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href) await main();
