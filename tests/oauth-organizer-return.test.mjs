import { test } from "vitest";
import assert from "node:assert/strict";
import { safeOrganizerReturnTo } from "@/lib/guest-login";
import { googleOrganizerOrigin } from "@/lib/google-organizer-origin";

test("offer selection stays internal and validates the selected plan", () => {
  const path = "/organizador/assinatura/ofertas?tipo=mensal&plano=507f1f77bcf86cd799439010";
  assert.equal(safeOrganizerReturnTo(path), path);
  assert.equal(safeOrganizerReturnTo(path + "&next=https://evil.invalid"), path);
  assert.equal(safeOrganizerReturnTo("//evil.invalid/organizador/assinatura/ofertas"), "/organizador");
  assert.equal(safeOrganizerReturnTo("/organizador/assinatura/ofertas?tipo=x&plano=bad"), "/organizador/assinatura/ofertas");
});
test("preview OAuth uses a deployment-configured origin", () => {
  const keys = ["VERCEL_ENV", "VERCEL_BRANCH_URL", "GOOGLE_OAUTH_PREVIEW_ORIGIN"];
  const old = Object.fromEntries(keys.map(key => [key, process.env[key]]));
  try {
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_BRANCH_URL = "preview.example.invalid";
    delete process.env.GOOGLE_OAUTH_PREVIEW_ORIGIN;
    assert.equal(googleOrganizerOrigin("https://prod.example.invalid", "https://untrusted.invalid"), "https://preview.example.invalid");
    process.env.VERCEL_ENV = "production";
    assert.equal(googleOrganizerOrigin("https://prod.example.invalid", "https://untrusted.invalid"), "https://prod.example.invalid");
  } finally { for (const key of keys) { if (old[key] === undefined) delete process.env[key]; else process.env[key] = old[key]; } }
});
