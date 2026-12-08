import "next/dist/server/node-environment-baseline.js";
import { fileURLToPath } from "node:url";
import { vi } from "vitest";

const root = new URL("../../", import.meta.url);
const registered = new Set();

function moduleId(name) {
  if (name.startsWith("@/")) return fileURLToPath(new URL(name.slice(2), root));
  if (/^(app|features|lib|models|shared)\//.test(name)) return fileURLToPath(new URL(name, root));
  return name;
}

function moduleExports(name, value) {
  if (value && Object.hasOwn(value, "default")) return value;
  if (typeof value === "function" || /^(?:@\/)?models\//.test(name)) return { default: value };
  return value;
}

/** Native Vitest imports keep production modules intact; fixtures replace explicit IO boundaries only. */
export function securityModuleLoader(stubs = {}) {
  return async function load(relative) {
    for (const name of registered) vi.doUnmock(name);
    registered.clear();
    vi.resetModules();
    for (const [name, value] of Object.entries(stubs)) {
      const id = moduleId(name);
      vi.doMock(id, () => moduleExports(name, value));
      registered.add(id);
    }
    return import(fileURLToPath(new URL(relative, root)));
  };
}

export async function importSecurityModule(relative, stubs = {}) {
  return securityModuleLoader(stubs)(relative);
}
