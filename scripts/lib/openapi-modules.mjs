import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

const rootRef = "#/components/schemas/ApiError";
const partRef = "../../openapi.json" + rootRef;
const partsPrefix = "./openapi/paths/";
const serialize = value => JSON.stringify(value) + "\n";
const fileName = path => createHash("sha256").update(path).digest("hex") + ".json";
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);

// The generated schemas currently have one shared reference and no scoped IDs.
// Reject a new reference form rather than silently changing its resolution base.
function relocateReferences(value, source, destination) {
  if (Array.isArray(value)) return value.map(item => relocateReferences(item, source, destination));
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (["$id", "$anchor", "$dynamicRef", "$dynamicAnchor"].includes(key)) throw Error("Unsupported scoped OpenAPI reference: " + key);
    if (key === "$ref") {
      if (item !== source) throw Error("Unexpected OpenAPI schema reference: " + String(item));
      return [key, destination];
    }
    return [key, relocateReferences(item, source, destination)];
  }));
}

export function modularOpenApi(document) {
  if (!isRecord(document?.paths)) throw Error("OpenAPI paths must be an object");
  const parts = new Map(), paths = {};
  for (const [path, item] of Object.entries(document.paths)) {
    if (!path.startsWith("/") || !isRecord(item)) throw Error("Invalid OpenAPI Path Item: " + path);
    const name = fileName(path);
    if (parts.has(name)) throw Error("Duplicate OpenAPI path file");
    paths[path] = { $ref: partsPrefix + name };
    parts.set(name, relocateReferences(item, rootRef, partRef));
  }
  return { root: { ...document, paths }, parts };
}

export async function writeOpenApiModules(directory, document) {
  const { root, parts } = modularOpenApi(document);
  const partDirectory = join(directory, "openapi", "paths");
  await mkdir(partDirectory, { recursive: true });
  for (const entry of await readdir(partDirectory, { withFileTypes: true })) {
    if (!entry.isFile() || !/^[a-f0-9]{64}\.json$/.test(entry.name)) throw Error("Unexpected file in generated OpenAPI directory: " + entry.name);
    if (!parts.has(entry.name)) await unlink(join(partDirectory, entry.name));
  }
  await Promise.all([...parts].map(([name, item]) => writeFile(join(partDirectory, name), serialize(item))));
  await writeFile(join(directory, "openapi.json"), serialize(root));
}

export async function readOpenApiModules(directory) {
  const root = JSON.parse(await readFile(join(directory, "openapi.json"), "utf8"));
  if (!isRecord(root?.paths)) throw Error("OpenAPI paths must be an object");
  const expected = new Map();
  for (const [path, reference] of Object.entries(root.paths)) {
    const name = fileName(path);
    if (!path.startsWith("/") || !isRecord(reference) || Object.keys(reference).length !== 1 || reference.$ref !== partsPrefix + name) {
      throw Error("Unexpected OpenAPI Path Item reference: " + path);
    }
    if (expected.has(name)) throw Error("Duplicate OpenAPI path file");
    expected.set(name, path);
  }
  const partDirectory = join(directory, "openapi", "paths");
  const entries = await readdir(partDirectory, { withFileTypes: true });
  for (const entry of entries) if (!entry.isFile()) throw Error("OpenAPI parts must be regular files: " + entry.name);
  assert.deepStrictEqual(entries.map(entry => entry.name).sort(), [...expected.keys()].sort(), "OpenAPI path files are missing or unexpected");
  const paths = Object.fromEntries(await Promise.all([...expected].map(async ([name, path]) => {
    // Derive the filename from the route, never follow an arbitrary supplied URI.
    const item = JSON.parse(await readFile(join(partDirectory, name), "utf8"));
    if (!isRecord(item)) throw Error("Invalid OpenAPI Path Item: " + path);
    return [path, relocateReferences(item, partRef, rootRef)];
  })));
  return { ...root, paths };
}

export async function verifyOpenApiModules(directory, document) {
  assert.deepStrictEqual(await readOpenApiModules(directory), document,
    "OpenAPI is stale: run node scripts/audit-api-routes.mjs --write and review the diff");
}
