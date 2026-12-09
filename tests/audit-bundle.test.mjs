import { test, expect } from "vitest";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseClientManifest, assetPath, routeAssets, routeName, auditBuild } from "../scripts/audit-bundle.mjs";

const source = (entry, data) => "globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST[" + JSON.stringify(entry) + "]=" + JSON.stringify(data) + ";\n";
const next165 = await readFile(new URL("./fixtures/next16.5/client-reference-manifest.js", import.meta.url), "utf8");
const emittedAssets = [
  "static/chunks/0bw1za8svchad.js", "static/chunks/13vrs4ote4r89.js", "static/chunks/1jl59yvlnctzw.css",
  "static/chunks/1u2q1b0cu6br3.js", "static/chunks/2-ur06iidg33v.js", "static/chunks/29eqovvmh0_i2.js",
  "static/chunks/2dmpxa0j3vnm4.css", "static/chunks/2y1wmmada1y-w.js",
];
test("parse generated JSON assignment without executing manifest code", () => {
  expect(parseClientManifest(source("/page", {entryJS:{}}))).toEqual({entry:"/page",data:{entryJS:{}}});
  expect(() => parseClientManifest("globalThis.__RSC_MANIFEST[\"/page\"]=(()=>({}))();")).toThrow();
});
test("decode an actual Next 16.5 build and retain entry CSS, entry JS and client chunks", () => {
  const { entry, data } = parseClientManifest(next165);
  expect(entry).toBe("/_not-found/page");
  expect(data.clientModules["[project]/components/ui/sonner.tsx"]).toEqual({ id: 203484, name: "*", chunks: ["/_next/static/chunks/1u2q1b0cu6br3.js", "/_next/static/chunks/2y1wmmada1y-w.js"], async: false });
  expect(data.ssrModuleMapping["253348"]["*"].chunks).toHaveLength(14);
  expect(data.ssrModuleMapping["253348"]["*"].chunks[9]).toBe("server/chunks/ssr/_0d9ri9sqspxx-._.js");
  expect(routeAssets(data)).toEqual({ entry: emittedAssets, referenced: emittedAssets });
});
test.each([
  ["unknown helper body", next165.replace("const parts = [];", "const parts = []; globalThis.manifestExecuted = true;")],
  ["out of bounds reference", next165.replace("[s[0],s[1]]", "[s[999999],s[1]]")],
  ["out of bounds slice", next165.replace("r(24,4)", "r(24,999999)")],
  ["unknown call", next165.replace("e(203484,l[0])", "require(203484,l[0])")],
  ["unknown statement", next165.replace("const m =", "globalThis.manifestExecuted = true; const m =")],
  ["duplicate data binding", next165.replace("const m =", "const s = []; const m =")],
  ["object prototype setter", next165.replace('"moduleLoading":', '"__proto__":')],
  ["unexpected target", next165.replace("globalThis.__RSC_MANIFEST ??=", "globalThis.otherManifest ??=")],
  ["truncated source", next165.slice(0, -7)],
  ["trailing statement", next165 + "globalThis.manifestExecuted = true;"],
  ["legacy expression", 'globalThis.__RSC_MANIFEST["/page"]=JSON.parse("{}");'],
  ["legacy injected prefix", 'globalThis.manifestExecuted = true; globalThis.__RSC_MANIFEST["/page"]={};'],
])("reject %s without executing source", (_name, manifest) => {
  expect(() => parseClientManifest(manifest)).toThrow();
  expect(Object.hasOwn(globalThis, "manifestExecuted")).toBe(false);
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
test("measure real-format route entries including CSS instead of accepting an empty report", async () => {
  const root = await mkdtemp(join(tmpdir(), "conviteplus-bundle-next165-"));
  try {
    await mkdir(join(root, "server/app/_not-found"), { recursive: true });
    await mkdir(join(root, "static/chunks"), { recursive: true });
    await writeFile(join(root, "server/app-paths-manifest.json"), JSON.stringify({ "/_not-found/page": "app/_not-found/page.js" }));
    await writeFile(join(root, "build-manifest.json"), JSON.stringify({ rootMainFiles: [] }));
    await writeFile(join(root, "server/app/_not-found/page_client-reference-manifest.js"), next165);
    for (const path of emittedAssets) await writeFile(join(root, path), "/* emitted asset */\n");
    const report = await auditBuild(root);
    expect(report.coverage).toEqual({ pages: 1, measured: 1, incomplete: 0 });
    expect(report.routes[0].entryAssets).toMatchObject({ files: 8, bytes: 160, missing: [] });
    expect(report.routes[0].files).toEqual(emittedAssets);
  } finally { await rm(root, { recursive: true, force: true }); }
});
