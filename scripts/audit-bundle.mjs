// Measure emitted Next.js assets after next build, without starting a server,
// reading customer data or executing JavaScript from generated manifests.
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { join, resolve, dirname, relative, sep } from "node:path";
import { gzipSync, brotliCompressSync, constants } from "node:zlib";
import { pathToFileURL } from "node:url";

export function parseClientManifest(source) {
  const assignment = /globalThis\.__RSC_MANIFEST\[\s*("(?:\\.|[^"\\])*")\s*\]\s*=\s*([\s\S]+?)\s*;?\s*$/.exec(source);
  if (!assignment) throw Error("Unsupported Next.js client-reference manifest");
  const data = JSON.parse(assignment[2]);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw Error("Invalid client-reference data");
  return { entry: JSON.parse(assignment[1]), data };
}
export function assetPath(value) {
  if (typeof value !== "string") return null;
  const normalized = value.replace(/^\/?_next\//, "").replace(/^\//, "");
  if (!/^static\/[A-Za-z0-9_./%~-]+\.(?:js|css)$/.test(normalized)) return null;
  if (normalized.split("/").some(part => !part || part === "." || part === "..")) return null;
  return normalized;
}
function collect(value, target) {
  if (typeof value === "string") {
    const path = assetPath(value);
    if (path) target.add(path);
  } else if (Array.isArray(value)) {
    for (const item of value) collect(item, target);
  } else if (value && typeof value === "object" && value.inlined !== true) {
    // CSS records can carry inline source; count only emitted files.
    if ("path" in value) collect(value.path, target);
    else for (const item of Object.values(value)) collect(item, target);
  }
}
export function routeAssets(data, runtime = []) {
  const entry = new Set(), modules = new Set();
  collect(runtime, entry);
  collect(data.entryJS, entry);
  collect(data.entryCSS, entry);
  for (const mod of Object.values(data.clientModules ?? {})) collect(mod?.chunks, modules);
  return { entry: [...entry].sort(), referenced: [...new Set([...entry, ...modules])].sort() };
}
export function routeName(entry) {
  return "/" + entry.split("/").filter(part => part && part !== "page" && !part.startsWith("(") && !part.startsWith("@")).join("/");
}
async function files(root, dir = root) {
  const found = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await files(root, path));
    else if (entry.isFile() && /\.(js|css)$/.test(entry.name)) found.push(relative(root, path).split(sep).join("/"));
  }
  return found.sort();
}
export async function auditBuild(root) {
  const paths = JSON.parse(await readFile(join(root, "server", "app-paths-manifest.json"), "utf8"));
  const build = JSON.parse(await readFile(join(root, "build-manifest.json"), "utf8"));
  const all = (await files(join(root, "static"))).map(path => "static/" + path);
  if (!all.length) throw Error("No emitted JS/CSS assets");
  const measurements = new Map();
  for (const path of all) {
    const bytes = await readFile(join(root, path));
    measurements.set(path, { bytes: bytes.length, gzipBytes: gzipSync(bytes, {level: 6}).length,
      brotliBytes: brotliCompressSync(bytes, {params: {[constants.BROTLI_PARAM_QUALITY]: 5}}).length });
  }
  function summarize(paths) {
    const out = { files: 0, bytes: 0, gzipBytes: 0, brotliBytes: 0 };
    const missing = [];
    for (const path of new Set(paths)) {
      const measured = measurements.get(path);
      if (!measured) { missing.push(path); continue; }
      out.files++;
      for (const key of ["bytes","gzipBytes","brotliBytes"]) out[key] += measured[key];
    }
    return { ...out, missing };
  }
  const routes = [];
  const runtime = [...(build.rootMainFiles ?? []), ...(build.polyfillFiles ?? [])];
  for (const [entry, serverPath] of Object.entries(paths).sort(([a],[b]) => a.localeCompare(b))) {
    if (!entry.endsWith("/page")) continue;
    if (typeof serverPath !== "string" || !/^app\/.+\/?page\.js$|^app\/page\.js$/.test(serverPath) || serverPath.split("/").includes("..")) {
      throw Error("Unexpected app page path: " + entry);
    }
    const manifest = join(root, "server", serverPath.replace(/\.js$/, "_client-reference-manifest.js"));
    let source;
    try { source = await readFile(manifest, "utf8"); }
    catch (error) { if (error.code !== "ENOENT") throw error; routes.push({ entry, route: routeName(entry), status: "manifest_missing" }); continue; }
    const { data } = parseClientManifest(source);
    const assets = routeAssets(data, runtime);
    const entryTotals = summarize(assets.entry);
    const referencedTotals = summarize(assets.referenced);
    routes.push({ entry, route: routeName(entry), status: referencedTotals.missing.length ? "assets_missing" : assets.referenced.length ? "measured" : "no_assets",
      entryAssets: entryTotals, referencedAssets: referencedTotals, files: assets.referenced });
  }
  const measured = routes.filter(route => route.status === "measured");
  if (!measured.length) throw Error("No app route could be measured; inspect build manifest format");
  const shared = new Map();
  for (const row of measured) for (const path of row.files) shared.set(path, (shared.get(path) ?? 0) + 1);
  return { schemaVersion: 1, method: "Next.js App Router client-reference manifests plus root runtime; unique emitted assets; local compression estimates, not actual network transfer",
    totals: summarize(all), coverage: { pages: routes.length, measured: measured.length, incomplete: routes.length - measured.length },
    sharedAcrossMeasuredRoutes: summarize([...shared].filter(([, count]) => count === measured.length).map(([path]) => path)),
    largestAssets: [...measurements].sort((a,b) => b[1].bytes - a[1].bytes).slice(0,20).map(([path,size]) => ({ path,...size })),
    routes: routes.sort((a,b) => (b.referencedAssets?.bytes ?? 0) - (a.referencedAssets?.bytes ?? 0) || a.entry.localeCompare(b.entry)) };
}
async function main() {
  const root = resolve(process.argv[2] ?? ".next"), output = resolve(process.argv[3] ?? "test-results/bundle/routes.json");
  const report = await auditBuild(root);
  await mkdir(dirname(output), {recursive: true});
  await writeFile(output, JSON.stringify(report,null,2) + "\n");
  console.log("Bundle audit:", JSON.stringify({coverage:report.coverage,totals:report.totals}));
  for (const route of report.routes.slice(0,10)) console.log(route.route, route.referencedAssets?.gzipBytes ?? route.status);
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await main();
