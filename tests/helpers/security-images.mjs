import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import ts from "typescript";
import sharp from "sharp";
const require = createRequire(import.meta.url);
const root = new URL("../../", import.meta.url);

export function loadImageSource(path, dependencies = {}, cache = new Map()) {
  if (cache.has(path)) return cache.get(path).exports;
  const mod = { exports: {} }; cache.set(path, mod);
  const source = readFileSync(new URL(path, root), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  Function("require", "module", "exports", output)(name => {
    if (Object.hasOwn(dependencies, name)) return dependencies[name];
    if (name.startsWith("@/")) {
      const base = name.slice(2);
      const file = [base + ".ts", base + ".tsx", base + ".mjs"].find(candidate => existsSync(new URL(candidate, root)));
      if (file?.endsWith(".mjs")) return require(new URL(file, root).pathname);
      if (file) return loadImageSource(file, dependencies, cache);
    }
    return require(name);
  }, mod, mod.exports);
  return mod.exports;
}

export async function imageFixture(format = "png", options = {}) {
  const source = sharp({ create: { width: 8, height: 5, channels: 4, background: { r: 90, g: 140, b: 190, alpha: 0.5 } } });
  const transformed = options.metadata ? source.withMetadata({ orientation: 6 }).withExifMerge({ IFD0: { Artist: "private-personal-metadata" } }) : source;
  return transformed[format]().toBuffer();
}

export function uploadDependencies(options = {}) {
  const receipts = options.receipts ?? [];
  const deps = {
    "@/lib/mongodb": async () => {},
    "@/lib/admin-settings": { getCloudinaryCredentials: options.credentials ?? (async () => ({ cloudName: "fixture", apiKey: "fixture-key", apiSecret: "fixture-secret-only" })) },
    "@/models/ManagedImageDB": { create: async value => { receipts.push(value); } },
  };
  const sanitizer = loadImageSource("lib/image-sanitizer.ts", deps);
  deps["@/lib/image-sanitizer"] = sanitizer;
  const uploader = loadImageSource("lib/event-image-upload.ts", deps);
  return { dependencies: { "@/lib/event-image-upload": uploader, "@/lib/image-sanitizer": sanitizer }, uploader, sanitizer, receipts };
}

export function successfulImageProvider(calls = []) {
  return async (url, options) => {
    calls.push({ url, options });
    const form = options.body, file = form.get("file");
    const publicId = form.get("folder") + "/" + form.get("public_id");
    const format = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
    return Response.json({ resource_type: "image", public_id: publicId, format, bytes: file.size, secure_url: "https://res.cloudinary.com/fixture/image/upload/v123/" + publicId + "." + format });
  };
}
