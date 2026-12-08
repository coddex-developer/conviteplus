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
 assert.equal(m.tsxFiles,5);assert.equal(m.apiRoutes,1);assert.equal(m.rawButtonFiles,1);assert.equal(m.rawInputFiles,1);assert.equal(m.pages,2);assert.equal(m.panelPages,1);assert.equal(m.pagesWithDirectPageHeader,1);assert.equal(m.globalCssLines,3);assert.deepEqual(m.darkBlocks,[2,3]);assert.deepEqual(m.rootFontImports,['Geist','Lora']);assert.equal(m.windowConfirmOccurrences,1);assert.equal(m.loadingFiles,1);
 assert.ok(!(await walk(root)).includes('.env.local'));
});
test('rejects unrelated directory',async t=>{const root=await fixture(t,{'package.json':'{}'});await assert.rejects(audit(root),/Expected ConvitePlus/);});
test('does not traverse symbolic links',async t=>{const root=await fixture(t,{'app/a.tsx':'','private/.env.local':'fixture-only'});await symlink(join(root,'private'),join(root,'app','linked'),'dir');assert.deepEqual(await walk(root),['app/a.tsx']);});
