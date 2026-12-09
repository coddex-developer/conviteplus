import { test } from "vitest";
import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,rm,symlink} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
import {audit,walk} from '../scripts/audit-ui.mjs';
async function fixture(t,files){
 const root=await mkdtemp(join(tmpdir(),'conviteplus-audit-'));
 t.onTestFinished(()=>rm(root,{recursive:true,force:true}));
 for(const [p,s] of Object.entries(files)){const dest=join(root,p);await mkdir(dirname(dest),{recursive:true});await writeFile(dest,s);}
 return root;
}
test('counts direct signals; excludes generated sources and UI primitives',async t=>{
 const root=await fixture(t,{'package.json':'{}','app/globals.css':':root { --primary: blue; --app-line: gray; }\n.dark { color: white }\nhtml.dark { color: black }\n','app/layout.tsx':"import { Geist, Lora } from 'next/font/google';",'app/admin/page.tsx':'<PageHeader/><button/><input className="premium-page bg-red-500"/>;window.confirm("x");','app/page.tsx':'<div/>','components/ui/button.tsx':'<button/>','app/api/a/route.ts':'','app/loading.tsx':'','.next/app/a.tsx':'<button/>','node_modules/a/a.tsx':'<input/>','.env.local':'fixture-only'});
 const {metrics:m}=await audit(root);
 assert.equal(m.tsxFiles,5);assert.equal(m.apiRoutes,1);assert.equal(m.rawButtonFiles,1);assert.equal(m.rawInputFiles,1);assert.equal(m.pages,2);assert.equal(m.panelPages,1);assert.equal(m.pagesWithDirectPageHeader,1);assert.equal(m.globalCssLines,3);assert.equal(m.globalCssEntrypointLines,3);assert.deepEqual(m.darkBlocks,[{path:'app/globals.css',line:2},{path:'app/globals.css',line:3}]);assert.deepEqual(m.rootFontImports,['Geist','Lora']);assert.equal(m.windowConfirmOccurrences,1);assert.equal(m.loadingFiles,1);
 assert.equal(m.designSystems.appTokens,true);assert.equal(m.designSystems.shadcn,true);
 assert.ok(!(await walk(root)).includes('.env.local'));
});
test('audits split CSS imports once, retains entrypoint size and locates module dark blocks',async t=>{
 const root=await fixture(t,{
  'package.json':'{}',
  'app/globals.css':'@import "./styles/base.css";\n@import url("./styles/tokens.css") layer(tokens);\n@import "./styles/base.css";\n',
  'app/styles/base.css':'@import "./nested/dark.css";\n:root { --primary: blue; }\n',
  'app/styles/tokens.css':':root { --app-line: gray; }\n.dark { --app-line: white; }\n',
  'app/styles/nested/dark.css':'@import "../../globals.css";\nhtml.dark { --primary: white; }\n',
  'app/styles/unused.css':'html.dark { color: red; }\n'
 });
 const {schemaVersion,metrics:m}=await audit(root);
 assert.equal(schemaVersion,2);assert.equal(m.globalCssEntrypointLines,3);assert.equal(m.globalCssLines,9);
 assert.deepEqual(m.globalCssSources,[{path:'app/globals.css',lines:3},{path:'app/styles/base.css',lines:2},{path:'app/styles/nested/dark.css',lines:2},{path:'app/styles/tokens.css',lines:2}]);
 assert.equal(m.designSystems.appTokens,true);assert.equal(m.designSystems.shadcn,true);
 assert.deepEqual(m.darkBlocks,[{path:'app/styles/nested/dark.css',line:2},{path:'app/styles/tokens.css',line:2}]);
});
test('ignores remote, package, commented, generated, escaping and symlink CSS imports',async t=>{
 const external=await fixture(t,{'external.css':':root { --app-line: red; --primary: red; }\n.dark { color: red; }\n'});
 const root=await fixture(t,{
  'package.json':'{}',
  'app/globals.css':[
   '@import "https://example.invalid/remote.css";',
   '@import "tailwindcss";',
   '@import "../node_modules/package/tokens.css";',
   '@import "../.next/generated.css";',
   '@import "./linked.css";',
   `@import "../../${external.split('/').at(-1)}/external.css";`,
   '/* @import "./commented.css"; */',
   '@import "./missing.css";'
  ].join('\n'),
  'app/commented.css':':root { --app-line: red; --primary: red; }',
  'node_modules/package/tokens.css':':root { --app-line: red; --primary: red; }',
  '.next/generated.css':':root { --app-line: red; --primary: red; }'
 });
 await symlink(join(external,'external.css'),join(root,'app/linked.css'));
 const {metrics:m}=await audit(root);
 assert.deepEqual(m.globalCssSources,[{path:'app/globals.css',lines:8}]);
 assert.equal(m.globalCssLines,8);assert.equal(m.designSystems.appTokens,false);assert.equal(m.designSystems.shadcn,false);assert.deepEqual(m.darkBlocks,[]);
});
test('rejects unrelated directory',async t=>{const root=await fixture(t,{'package.json':'{}'});await assert.rejects(audit(root),/Expected ConvitePlus/);});
test('does not traverse symbolic links',async t=>{const root=await fixture(t,{'app/a.tsx':'','private/.env.local':'fixture-only'});await symlink(join(root,'private'),join(root,'app','linked'),'dir');assert.deepEqual(await walk(root),['app/a.tsx']);});
