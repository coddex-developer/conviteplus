import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from "node:assert/strict";
import { test, vi, beforeEach, afterEach } from "vitest";
import nextServer from "next/server.js";

const { NextRequest } = nextServer;
const mocks=["@/shared/http/contract","@/lib/mongodb","@/lib/admin-settings","@/models/AdminSettingsDB","@/lib/brand-logo","node:fs/promises","@/lib/admin-auth","@/lib/db-transaction","@/lib/audit"];
beforeEach(()=>{
  vi.doMock("@/shared/http/contract",()=>contractTestDependencies());
  vi.doMock("@/lib/mongodb",()=>({default:async()=>{}}));
  vi.doMock("@/lib/admin-settings",()=>({getCloudinaryCredentials:async()=>{throw Error("Unexpected Cloudinary credentials access");}}));
  vi.doMock("@/models/AdminSettingsDB",()=>({default:{}}));
});
afterEach(()=>{
  for(const name of mocks)vi.doUnmock(name);
  vi.resetModules();
});
const url = "https://res.cloudinary.com/example/image/upload/v123/conviteplus/branding/12345678-1234-4234-8234-123456789abc.png";
test("branding only accepts managed HTTPS Cloudinary assets", async () => {
  const logo=await import("@/lib/brand-logo");
  assert.equal(logo.managedBrandLogo(url)?.url, url);
  for (const bad of [url.replace("https:", "http:"), url.replace("res.cloudinary.com", "other.example"), url.replace("branding", "profiles"), url + "?x=1", url.replace(".png", ".svg")]) {
    assert.equal(logo.managedBrandLogo(bad), null);
  }
});

test("brand upload validates image type, length and dimensions", async () => {
  const logo=await import("@/lib/brand-logo");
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
  vi.doMock("@/lib/brand-logo",()=>({readBrandLogo:async()=>current}));
  vi.doMock("node:fs/promises",()=>({readFile:async path=>{assert.match(path,/logoIcon\.png$/);return Buffer.from([137,80,78,71]);}}));
  const { GET }=await import("@/app/api/public/brand-logo/route");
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
  const logo=await import("@/lib/brand-logo");
  vi.doMock("@/lib/admin-auth",()=>({getAdminSession:async()=>actor,getFreshAdminSession:async()=>actor}));
  vi.doMock("@/lib/brand-logo",()=>({...logo,uploadBrandLogo:async()=>{uploads++;return url;}}));
  vi.doMock("@/lib/db-transaction",()=>({withDbTransaction:async fn=>fn({})}));
  vi.doMock("@/lib/audit",()=>({recordAudit:async()=>{}}));
  vi.doMock("@/models/AdminSettingsDB",()=>({default:{findOneAndUpdate:async()=>{writes++;return {_id:"settings"};}}}));
  const { PATCH }=await import("@/app/api/admin/branding/route");
  const request = origin => new NextRequest("https://example.test/api/admin/branding", { method: "PATCH", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify({ reset: true }) });
  assert.equal((await PATCH(request("https://example.test"))).status, 401);
  actor = { id: "admin" };
  assert.equal((await PATCH(request("https://other.test"))).status, 403);
  assert.equal(writes, 0);
  assert.equal((await PATCH(request("https://example.test"))).status, 200);
  assert.equal(writes, 1);
  assert.equal(uploads, 0);
});
