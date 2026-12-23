import { NextRequest } from "next/server";
import assert from "node:assert/strict";
import { test, vi } from "vitest";
import { contractTestDependencies } from "./helpers/api-contract.mjs";
import { importSecurityModule } from "./helpers/security-module-vitest.mjs";
import { imageFixture } from "./helpers/security-images-vitest.mjs";

test("branding rejects truncated PNG before rendering and only renders re-encoded pixels", async () => {
  const actor = async () => ({ id: "admin" });
  const renderBrand = vi.fn(async () => ({ full: "", icon: "", email: "" }));
  const settings = { findOne: () => ({ select: () => ({ lean: async () => null }) }) };
  const credentials = vi.fn(async () => ({}));
  const { PATCH } = await importSecurityModule("app/api/admin/branding/route.ts", {
    "@/shared/http/contract": contractTestDependencies(),
    "@/lib/admin-auth": { getAdminSession: actor, getFreshAdminSession: actor },
    "@/lib/brand-render": { renderBrand },
    "@/lib/admin-settings": { getCloudinaryCredentials: credentials },
    "@/lib/mongodb": async () => {},
    "@/models/AdminSettingsDB": settings,
    "@/lib/db-transaction": {}, "@/lib/audit": {},
  });
  const send = bytes => PATCH(new NextRequest("https://example.test/api/admin/branding", {
    method: "PATCH", headers: { origin: "https://example.test", "content-type": "application/json" },
    body: JSON.stringify({ logo: "data:image/png;base64," + bytes.toString("base64") }),
  }));
  const png = await imageFixture();
  assert.equal((await send(png.subarray(0, 33))).status, 400);
  assert.equal(renderBrand.mock.calls.length, 0);
  assert.equal(credentials.mock.calls.length, 0);
  const marker = Buffer.from("trailing-fixture-marker");
  // Provider intentionally unconfigured. The render must happen before upload.
  assert.equal((await send(Buffer.concat([png, marker]))).status, 502);
  assert.equal(renderBrand.mock.calls.length, 1);
  assert.equal(renderBrand.mock.calls[0][0].includes(marker), false);
  assert.equal(credentials.mock.calls.length, 1);
});
