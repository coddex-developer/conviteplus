import { readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
const root = fileURLToPath(new URL("../../", import.meta.url));
const requirePackage = createRequire(import.meta.url);
requirePackage("next/dist/server/node-environment-baseline.js");

// Loads production modules unchanged; callers stub only external IO or the local DB connection.
export function securityModuleLoader(stubs = {}) {
  const cache = new Map();
  function load(relative) {
    if (Object.hasOwn(stubs, relative)) return stubs[relative];
    if (cache.has(relative)) return cache.get(relative).exports;
    const filename = resolve(root, relative);
    const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    });
    const mod = { exports: {} }; cache.set(relative, mod);
    Function("require", "module", "exports", outputText)(name => {
      if (Object.hasOwn(stubs, name)) return stubs[name];
      if (!name.startsWith("@/") && !name.startsWith(".")) return requirePackage(name);
      const path = name.startsWith("@/") ? name.slice(2) : resolve(dirname(filename), name).slice(root.length);
      const target = [path, path + ".ts", path + "/index.ts"].find(candidate => statSync(resolve(root, candidate), { throwIfNoEntry: false })?.isFile());
      if (!target) throw new Error("Module missing: " + name);
      if (target.endsWith(".mjs")) throw new Error("Provide the native ESM module to the fixture: " + target);
      return load(target);
    }, mod, mod.exports);
    return mod.exports;
  }
  return load;
}
