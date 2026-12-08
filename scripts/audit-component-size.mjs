import { readdir, readFile } from "node:fs/promises";
import { resolve, relative, join, sep } from "node:path";
import { pathToFileURL } from "node:url";

export function checkComponentSize(path, source, policy) {
  const normalized = path.split(sep).join("/");
  const lines = source ? source.replace(/\r?\n$/, "").split(/\r?\n/).length : 0;
  const exception = Object.hasOwn(policy.exceptions, normalized);
  const limit = exception ? policy.exceptions[normalized] : policy.limit;
  return { path: normalized, lines, limit, exception, valid: lines <= limit };
}

async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const result = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isSymbolicLink()) throw Error("Unexpected symlink in component sources");
    if (entry.isDirectory()) result.push(...await files(path));
    else if (entry.isFile() && entry.name.endsWith(".tsx")) result.push(path);
  }
  return result;
}

export async function auditComponentSize(root = ".") {
  root = resolve(root);
  const policy = JSON.parse(await readFile(join(root, "docs/decisions/0002-component-size-exceptions.json"), "utf8"));
  if (policy.limit !== 400 || !policy.adr || typeof policy.exceptions !== "object") throw Error("Invalid component size policy");
  const reports = [];
  for (const directory of ["app", "components", "features", "shared"]) {
    for (const path of await files(join(root, directory))) {
      reports.push(checkComponentSize(relative(root, path), await readFile(path, "utf8"), policy));
    }
  }
  const known = new Set(reports.map(report => report.path));
  for (const path of Object.keys(policy.exceptions)) {
    if (!known.has(path) || !Number.isInteger(policy.exceptions[path]) || policy.exceptions[path] <= policy.limit) throw Error("Invalid or stale exception: " + path);
  }
  return reports;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const reports = await auditComponentSize();
  const failures = reports.filter(report => !report.valid);
  console.log(JSON.stringify({ files: reports.length, namedExceptions: reports.filter(report => report.exception).length, failures }));
  if (failures.length) process.exitCode = 1;
}
