import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
test("CSS modules retain the reviewed declarations and explicit cascade order", () => {
  const manifest = JSON.parse(read("docs/audit/css-modules-preservation.json"));
  const combined = manifest.modules.map(read).join("");
  expect(createHash("sha256").update(combined).digest("hex")).toBe(manifest.sha256);
  const imports = Array.from(read("app/globals.css").matchAll(/@import "\.\/(styles\/[^\"]+)";/g), match => "app/" + match[1]);
  expect(imports.slice(0,manifest.modules.length)).toEqual(manifest.modules);
  expect(imports.slice(manifest.modules.length)).toEqual(manifest.additionalModules);
});
