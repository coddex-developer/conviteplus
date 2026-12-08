import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";
import nextServer from "next/server.js";

const { NextRequest } = nextServer;
const loadPackage = createRequire(import.meta.url);
function loadSource(filename, dependencies) {
  if (dependencies["@/lib/admin-auth"]?.getAdminSession && !dependencies["@/lib/admin-auth"].getFreshAdminSession) { dependencies = { ...dependencies, "@/lib/admin-auth": { ...dependencies["@/lib/admin-auth"], getFreshAdminSession: dependencies["@/lib/admin-auth"].getAdminSession } }; }
  dependencies = { "@/shared/http/contract": contractTestDependencies(), ...dependencies };
  const source = readFileSync(new URL(`../${filename}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  Function("require", "module", "exports", outputText)(
    (name) => Object.hasOwn(dependencies, name) ? dependencies[name] : loadPackage(name), mod, mod.exports,
  );
  return mod.exports;
}
const url = "https://res.cloudinary.com/example/image/upload/v123/conviteplus/branding/12345678-1234-4234-8234-123456789abc.png";
const logo = loadSource("lib/brand-logo.ts", {
  "@/lib/mongodb": async () => {},
  "@/lib/admin-settings": {},
  "@/models/AdminSettingsDB": {},
});

test("branding only accepts managed HTTPS Cloudinary assets", () => {
  assert.equal(logo.managedBrandLogo(url)?.url, url);
  for (const bad of [url.replace("https:", "http:"), url.replace("res.cloudinary.com", "other.example"), url.replace("branding", "profiles"), url + "?x=1", url.replace(".png", ".svg")]) {
    assert.equal(logo.managedBrandLogo(bad), null);
  }
});

test("brand upload validates image type, length and dimensions", () => {
  const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jE3sAAAAASUVORK5CYII=";
  assert.equal(logo.validBrandLogoData(png), true);
  assert.equal(logo.validBrandLogoData("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(logo.validBrandLogoData("data:image/png;base64,AAAA"), false);
  const large = Buffer.from(png.split(",")[1], "base64");
  large.writeUInt32BE(2048, 16);
  assert.equal(logo.validBrandLogoData("data:image/png;base64," + large.toString("base64")), false);
});

test("public logo returns configured image without caching and falls back to bundled PNG", async () => {
  let current = url;
  const { GET } = loadSource("app/api/public/brand-logo/route.ts", {
    "@/lib/brand-logo": { readBrandLogo: async () => current },
    "node:fs/promises": { readFile: async path => { assert.match(path, /logoIcon\.png$/); return Buffer.from([137,80,78,71]); } },
  });
  const request = new Request("https://example.test/api/public/brand-logo?variant=icon");
  const configured = await GET(request);
  assert.equal(configured.status, 307);
  assert.equal(configured.headers.get("location"), url);
  assert.match(configured.headers.get("cache-control"), /no-store/);
  current = "";
  const fallback = await GET(request);
  assert.equal(fallback.status, 200);
  assert.equal(fallback.headers.get("content-type"), "image/png");
});

test("branding writes require admin authorization and reject foreign origins", async () => {
  let actor = null;
  let uploads = 0;
  let writes = 0;
  const { PATCH } = loadSource("app/api/admin/branding/route.ts", {
    "@/lib/admin-auth": { getAdminSession: async () => actor },
    "@/lib/brand-logo": { ...logo, uploadBrandLogo: async () => { uploads++; return url; } },
    "@/lib/db-transaction": { withDbTransaction: async fn => fn({}) },
    "@/lib/audit": { recordAudit: async () => {} },
    "@/models/AdminSettingsDB": { findOneAndUpdate: async () => { writes++; return { _id: "settings" }; } },
    "@/lib/mongodb": async () => {},
  });
  const request = origin => new NextRequest("https://example.test/api/admin/branding", { method: "PATCH", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }) });
  assert.equal((await PATCH(request("https://example.test"))).status, 401);
  actor = { id: "admin" };
  assert.equal((await PATCH(request("https://other.test"))).status, 403);
  assert.equal(writes, 0);
  assert.equal((await PATCH(request("https://example.test"))).status, 200);
  assert.equal(writes, 1);
  assert.equal(uploads, 0);
});
