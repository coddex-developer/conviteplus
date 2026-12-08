import { test, expect } from "vitest";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseClientManifest, assetPath, routeAssets, routeName, auditBuild } from "../scripts/audit-bundle.mjs";

const source = (entry, data) => "globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST[" + JSON.stringify(entry) + "]=" + JSON.stringify(data) + ";\n";
test("parse generated JSON assignment without executing manifest code", () => {
  expect(parseClientManifest(source("/page", {entryJS:{}}))).toEqual({entry:"/page",data:{entryJS:{}}});
  expect(() => parseClientManifest("globalThis.__RSC_MANIFEST[\"/page\"]=(()=>({}))();")).toThrow();
});
test("deduplicate runtime, entry and module assets; skip inline CSS and path traversal", () => {
  expect(assetPath("https://foreign.invalid/static/a.js")).toBeNull();
  expect(assetPath("static/../secret.js")).toBeNull();
  expect(assetPath("/_next/static/chunks/a.js")).toBe("static/chunks/a.js");
  const data={entryJS:{layout:["static/chunks/a.js"]},entryCSS:{layout:[{path:"static/a.css",inlined:false},{path:"static/b.css",inlined:true,content:"body{}"}]},clientModules:{widget:{chunks:["123","static/chunks/b.js","static/chunks/a.js"]}}};
  expect(routeAssets(data,["static/chunks/a.js"])).toEqual({entry:["static/a.css","static/chunks/a.js"],referenced:["static/a.css","static/chunks/a.js","static/chunks/b.js"]});
  expect(routeName("/organizador/(authenticated)/eventos/[id]/page")).toBe("/organizador/eventos/[id]");
});
test("audit emitted files and report missing route coverage, not fabricated zero bundles", async () => {
  const root=await mkdtemp(join(tmpdir(),"conviteplus-bundle-"));
  try {
    await mkdir(join(root,"server/app"),{recursive:true});
    await mkdir(join(root,"static/chunks"),{recursive:true});
    await writeFile(join(root,"server/app-paths-manifest.json"),JSON.stringify({"/page":"app/page.js","/missing/page":"app/missing/page.js","/api/x/route":"app/api/x/route.js"}));
    await writeFile(join(root,"build-manifest.json"),JSON.stringify({rootMainFiles:["static/chunks/runtime.js"]}));
    await writeFile(join(root,"static/chunks/runtime.js"),"const x = 1;\n");
    await writeFile(join(root,"static/chunks/page.js"),"const y = 2;\n");
    await writeFile(join(root,"server/app/page_client-reference-manifest.js"),source("/page",{entryJS:{page:["static/chunks/page.js"]}}));
    const report=await auditBuild(root);
    expect(report.coverage).toEqual({pages:2,measured:1,incomplete:1});
    expect(report.routes[0].referencedAssets.files).toBe(2);
    expect(report.routes[0].referencedAssets.bytes).toBe(26);
    expect(report.routes[1].status).toBe("manifest_missing");
    expect(report.totals.gzipBytes).toBeGreaterThan(0);
  } finally { await rm(root,{recursive:true,force:true}); }
});
