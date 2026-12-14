import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import ts from "typescript";

const cache = new Map();
const unknown = Symbol("unresolved");
const unwrap = node => {
  while (node && (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isSatisfiesExpression(node))) node = node.expression;
  return node;
};
const nameOf = node => ts.isIdentifier(node ?? {}) || ts.isStringLiteral(node ?? {}) ? node.text : undefined;
function descendants(node, predicate) { const out = []; const visit = n => { if (predicate(n)) out.push(n); ts.forEachChild(n, visit); }; if (node) visit(node); return out; }
function info(file) {
  file = resolve(file);
  if (cache.has(file)) return cache.get(file);
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
  const result = { file, source, declarations: new Map(), imports: new Map(), zod: new Set(["z"]) };
  cache.set(file, result);
  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) for (const item of statement.declarationList.declarations) if (nameOf(item.name)) result.declarations.set(nameOf(item.name), item.initializer);
    if (ts.isFunctionDeclaration(statement) && statement.name) result.declarations.set(statement.name.text, statement);
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier)) {
      const path = statement.moduleSpecifier.text, bindings = statement.importClause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) { if (path === "zod") result.zod.add(bindings.name.text); }
      if (bindings && ts.isNamedImports(bindings)) for (const binding of bindings.elements) {
        if (path === "zod" && (binding.propertyName?.text ?? binding.name.text) === "z") result.zod.add(binding.name.text);
        result.imports.set(binding.name.text, { path, name: binding.propertyName?.text ?? binding.name.text });
      }
    }
  }
  return result;
}
function importedFile(specifier, file) {
  const base = specifier.startsWith("@/") ? resolve(specifier.slice(2)) : specifier.startsWith(".") ? resolve(dirname(file), specifier) : null;
  return base && [base, base + ".ts", base + ".mts", base + ".mjs", base + "/index.ts"].find(path => existsSync(path) && /\.(?:[cm]?ts|mjs)$/.test(path));
}
function binding(name, node, unit) {
  for (let scope = node.parent; scope; scope = scope.parent) {
    if (!ts.isBlock(scope)) continue;
    for (const statement of scope.statements) if (ts.isVariableStatement(statement)) for (const item of statement.declarationList.declarations) if (nameOf(item.name) === name) return { node: item.initializer, unit };
  }
  if (unit.declarations.has(name)) return { node: unit.declarations.get(name), unit };
  const imported = unit.imports.get(name), target = imported && importedFile(imported.path, unit.file);
  if (target) { const next = info(target); return { node: next.declarations.get(imported.name), unit: next }; }
  return null;
}
function resolvedExpression(node, unit, seen = new Set()) {
  node = unwrap(node);
  if (!node || seen.has(node)) return null;
  if (!ts.isIdentifier(node)) return node;
  const found = binding(node.text, node, unit);
  return found ? resolvedExpression(found.node, found.unit, new Set(seen).add(node)) : null;
}
function value(node, unit, seen = new Set()) {
  node = unwrap(node); if (!node || seen.has(node)) return unknown; seen = new Set(seen).add(node);
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (node.kind === ts.SyntaxKind.NullKeyword) return null;
  if (ts.isIdentifier(node)) { const found = binding(node.text, node, unit); return found ? value(found.node, found.unit, seen) : unknown; }
  if (ts.isArrayLiteralExpression(node)) { const values = node.elements.map(n => value(n, unit, seen)); return values.includes(unknown) ? unknown : values; }
  if (ts.isObjectLiteralExpression(node)) {
    const result = {};
    for (const property of node.properties) { const key = nameOf(property.name); if (!key || !ts.isPropertyAssignment(property)) return unknown; const item = value(property.initializer, unit, seen); if (item === unknown) return unknown; result[key] = item; }
    return result;
  }
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) { const v = value(node.operand, unit, seen); return typeof v === "number" ? -v : unknown; }
  if (ts.isBinaryExpression(node)) {
    const a = value(node.left, unit, seen), b = value(node.right, unit, seen); if (typeof a !== "number" || typeof b !== "number") return unknown;
    const operations = { [ts.SyntaxKind.PlusToken]: () => a + b, [ts.SyntaxKind.MinusToken]: () => a - b, [ts.SyntaxKind.AsteriskToken]: () => a * b, [ts.SyntaxKind.SlashToken]: () => a / b };
    return operations[node.operatorToken.kind]?.() ?? unknown;
  }
  if (ts.isPropertyAccessExpression(node)) { const v = value(node.expression, unit, seen); return v !== unknown && v !== null && Object.hasOwn(v, node.name.text) ? v[node.name.text] : unknown; }
  return unknown;
}
function checked(schema, source) { return { ...schema, "x-runtime-validation": [...new Set([...(schema["x-runtime-validation"] ?? []), source.slice(0, 500)])] }; }
function schema(node, unit, seen = new Set()) {
  node = unwrap(node);
  if (!node || seen.has(node)) return { schema: checked({}, "Unresolved schema; consult the linked validator."), optional: false };
  seen = new Set(seen).add(node);
  if (ts.isIdentifier(node)) { const found = binding(node.text, node, unit); return found ? schema(found.node, found.unit, seen) : { schema: checked({}, node.text), optional: false }; }
  if (!ts.isCallExpression(node) || !ts.isPropertyAccessExpression(node.expression)) return { schema: checked({}, node.getText(unit.source)), optional: false };
  const method = node.expression.name.text, receiver = unwrap(node.expression.expression), args = node.arguments;
  const baseName = receiver?.getText(unit.source);
  const primitive = unit.zod.has(baseName) || [...unit.zod].some(name => baseName === name + ".iso");
  if (primitive) {
    if (["string", "number", "boolean"].includes(method)) return { schema: { type: method }, optional: false };
    if (method === "null") return { schema: { type: "null" }, optional: false };
    if (["any", "unknown"].includes(method)) return { schema: {}, optional: false };
    if (method === "never") return { schema: { not: {} }, optional: false };
    if (["email", "uuid", "url", "datetime", "date"].includes(method)) return { schema: { type: "string", format: { datetime: "date-time", url: "uri" }[method] ?? method }, optional: false };
    if (method === "literal") { const v = value(args[0], unit); return { schema: v === unknown ? checked({}, node.getText(unit.source)) : Array.isArray(v) ? { enum: v } : { const: v, type: v === null ? "null" : typeof v }, optional: false }; }
    if (method === "enum") { const v = value(args[0], unit); return { schema: Array.isArray(v) ? { type: "string", enum: v } : checked({ type: "string" }, node.getText(unit.source)), optional: false }; }
    if (method === "array") return { schema: { type: "array", items: schema(args[0], unit, seen).schema }, optional: false };
    if (method === "object" || method === "strictObject") {
      const properties = {}, required = []; let unresolved = false;
      const fields = unwrap(args[0]);
      if (fields && ts.isObjectLiteralExpression(fields)) for (const property of fields.properties) {
        const key = nameOf(property.name), expr = ts.isPropertyAssignment(property) ? property.initializer : ts.isShorthandPropertyAssignment(property) ? property.name : null;
        if (!key || !expr) { unresolved = true; continue; }
        const item = schema(expr, unit, seen); properties[key] = item.schema; if (!item.optional) required.push(key);
      }
      else unresolved = true;
      const result = { type: "object", properties, ...(required.length ? { required } : {}), additionalProperties: method !== "strictObject" || unresolved };
      return { schema: unresolved ? checked(result, node.getText(unit.source)) : result, optional: false };
    }
    if (method === "union" || method === "discriminatedUnion") {
      const options = unwrap(args[method === "union" ? 0 : 1]);
      return { schema: options && ts.isArrayLiteralExpression(options) ? { [method === "union" ? "anyOf" : "oneOf"]: options.elements.map(n => schema(n, unit, seen).schema) } : checked({}, node.getText(unit.source)), optional: false };
    }
    if (method === "record") { const key = args.length > 1 ? schema(args[0], unit, seen).schema : { type: "string" }; return { schema: { type: "object", propertyNames: key, additionalProperties: schema(args.at(-1), unit, seen).schema }, optional: false }; }
    return { schema: checked({}, node.getText(unit.source)), optional: false };
  }
  const base = schema(receiver, unit, seen), result = structuredClone(base.schema), arg = value(args[0], unit);
  if (["optional", "default", "prefault"].includes(method)) return { schema: arg !== unknown && method !== "optional" ? { ...result, default: arg } : result, optional: true };
  if (method === "nullable" || method === "nullish") return { schema: { anyOf: [result, { type: "null" }] }, optional: base.optional || method === "nullish" };
  if (method === "strict") result.additionalProperties = false;
  else if (method === "strip" || method === "passthrough") result.additionalProperties = true;
  else if (method === "int") result.type = "integer";
  else if (["min", "max", "length"].includes(method) && typeof arg === "number") {
    const lower = result.type === "string" ? "minLength" : result.type === "array" ? "minItems" : "minimum", upper = result.type === "string" ? "maxLength" : result.type === "array" ? "maxItems" : "maximum";
    if (method !== "max") result[lower] = arg; if (method !== "min") result[upper] = arg;
  }
  else if (method === "nonnegative") result.minimum = 0;
  else if (method === "positive") result.exclusiveMinimum = 0;
  else if (method === "email" || method === "url" || method === "uuid" || method === "datetime") result.format = { url: "uri", datetime: "date-time" }[method] ?? method;
  else if (method === "regex" && ts.isRegularExpressionLiteral(resolvedExpression(args[0], unit) ?? {})) {
    const raw = resolvedExpression(args[0], unit).text, end = raw.lastIndexOf("/"), flags = raw.slice(end + 1); let pattern = raw.slice(1, end);
    if (flags === "i" && /\[(?:a-f0-9|0-9a-f)\]/.test(pattern)) { pattern = pattern.replace(/\[(?:a-f0-9|0-9a-f)\]/g, "[a-fA-F0-9]"); result.pattern = pattern; }
    else if (!flags) result.pattern = pattern;
    else return { schema: checked(result, raw), optional: base.optional };
  }
  else if (["extend", "safeExtend"].includes(method)) {
    const fields = unwrap(args[0]); const required = new Set(result.required ?? []);
    if (fields && ts.isObjectLiteralExpression(fields)) for (const property of fields.properties) {
      const key = nameOf(property.name), expr = ts.isPropertyAssignment(property) ? property.initializer : ts.isShorthandPropertyAssignment(property) ? property.name : null;
      if (!key || !expr) continue; const item = schema(expr, unit, seen);
      result.properties ??= {}; result.properties[key] = item.schema; if (item.optional) required.delete(key); else required.add(key);
    }
    if (required.size) result.required = [...required]; else delete result.required;
  }
  else if (method === "partial") { if (arg !== unknown && arg && typeof arg === "object") result.required = (result.required ?? []).filter(key => !arg[key]); else delete result.required; }
  else if (["pick", "omit"].includes(method) && arg !== unknown && arg && typeof arg === "object") {
    const keys = Object.keys(result.properties ?? {}).filter(key => method === "pick" ? arg[key] : !arg[key]);
    result.properties = Object.fromEntries(keys.map(key => [key, result.properties[key]])); result.required = (result.required ?? []).filter(key => keys.includes(key));
  }
  else if (["trim", "toLowerCase", "toUpperCase", "readonly", "brand", "describe"].includes(method)) { if (method === "describe" && typeof arg === "string") result.description = arg; }
  else return { schema: checked(result, node.getText(unit.source)), optional: base.optional };
  return { schema: result, optional: base.optional };
}
function factory(node, unit, seen = new Set()) {
  node = unwrap(node); if (!node || seen.has(node)) return null; seen = new Set(seen).add(node);
  if (ts.isIdentifier(node)) { const found = binding(node.text, node, unit); return found ? factory(found.node, found.unit, seen) : null; }
  if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
    if (["defineRoute", "withApiContract"].includes(node.expression.text)) return { node, unit };
    const found = binding(node.expression.text, node, unit); if (found) { const candidate = factory(found.node, found.unit, seen); if (candidate) return candidate; }
  }
  for (const call of descendants(node, ts.isCallExpression)) { if (call === node) continue; const candidate = factory(call, unit, seen); if (candidate) return candidate; }
  return null;
}
function property(object, key) { return ts.isObjectLiteralExpression(object ?? {}) ? object.properties.find(p => nameOf(p.name) === key)?.initializer : undefined; }
const bodyArgument = node => /\b(?:request|req)\.json\s*\(|\breadSmallJson\s*\(|^(?:body|raw|rawBody|input|data|payload|eventFields|fields)$/.test(unwrap(node)?.getText() ?? "");
function validators(handler, unit, seen = new Set()) {
  handler = unwrap(handler); if (!handler || seen.has(handler)) return []; seen = new Set(seen).add(handler);
  if (ts.isIdentifier(handler)) { const found = binding(handler.text, handler, unit); return found ? validators(found.node, found.unit, seen) : []; }
  const calls = descendants(handler, ts.isCallExpression), out = [];
  for (const call of calls) {
    if (ts.isPropertyAccessExpression(call.expression) && ["safeParse", "parse"].includes(call.expression.name.text) && call.expression.expression.getText() !== "JSON" && bodyArgument(call.arguments[0])) out.push({ node: call.expression.expression, unit });
    else if (ts.isIdentifier(call.expression) && call.arguments.some(arg => bodyArgument(arg) || ts.isIdentifier(arg) && ["request", "req"].includes(arg.text))) {
      const found = binding(call.expression.text, call, unit);
      if (found && ts.isFunctionDeclaration(found.node ?? {})) out.push(...validators(found.node, found.unit, seen));
    }
  }
  return out;
}

/** Static AST translation only: route modules and their imports are never evaluated. */
export function requestSchemaForOperation(file, method) {
  const manual = manualRequestSchema(file, method); if (manual) return manual;
  const unit = info(file), found = factory(unit.declarations.get(method), unit);
  if (!found) return null;
  const config = found.node.arguments[0]; let candidates;
  if (found.node.expression.text === "defineRoute") {
    const explicit = property(config, "schema"); candidates = explicit ? [{ node: explicit, unit: found.unit }] : [];
  } else candidates = validators(found.node.arguments[1], found.unit);
  if (!candidates.length) return null;
  // A method normally validates one input schema. A union of conditional input
  // validators documents accepted branches without asserting runtime refinements.
  const schemas = candidates.map(candidate => schema(candidate.node, candidate.unit).schema);
  const unique = [...new Map(schemas.map(item => [JSON.stringify(item), item])).values()];
  return unique.length === 1 ? unique[0] : { anyOf: unique, "x-runtime-validation": ["Conditional input branches are checked in the linked handler."] };
}

const objectSchema = (properties, required = Object.keys(properties), additionalProperties = false) => ({ type: "object", properties, ...(required.length ? { required } : {}), additionalProperties });
const objectId = { type: "string", pattern: "^[a-fA-F0-9]{24}$" };
const price = { type: "integer", minimum: 0, maximum: 99999999 };
const quantity = { type: "integer", minimum: 1, maximum: 10 };
const richDocument = { type: "object", "x-runtime-validation": ["lib/rich-text/document.ts: validateRichDocument; bounded nodes, depth, bytes, text and allowed content."] };
function manualRequestSchema(file, method) {
  const path = file.replace(/\\/g, "/").replace(/^.*\/app\//, "app/");
  let result;
  if (path === "app/api/admin/branding/route.ts" && method === "PATCH") {
    const logo={type:"string",maxLength:900000,"x-runtime-validation":["lib/brand-logo.ts: validBrandLogoData checks image magic bytes, dimensions and allowed image types."]};
    const percentage={type:"integer",minimum:0,maximum:100};
    const presentation=objectSchema({name:{type:"string",minLength:1,maxLength:60},showName:{type:"boolean"},shape:{enum:["original","circle","square","rounded","rectangle","pill"]},size:{enum:["small","normal","large"]},fit:{enum:["contain","cover"]},zoom:{type:"integer",minimum:100,maximum:200},x:percentage,y:percentage,radius:{type:"integer",minimum:0,maximum:50},background:{type:"string",pattern:"^(transparent|#[0-9a-fA-F]{6})$"}},["shape","size","fit","zoom","x","y","radius","background"]);
    result={oneOf:[objectSchema({reset:{const:true}}),objectSchema({logo}),objectSchema({presentation}),objectSchema({logo,presentation})]};
  }
  if (path === "app/api/public/ingressos/[id]/metrics/route.ts" && method === "POST") result = objectSchema({ consent: { const: true }, kind: { enum: ["view", "select"] } });
  if (path === "app/api/guest/events/[id]/ticket-order/route.ts" && method === "POST") result = { oneOf: [
    objectSchema({ lines: { type: "array", minItems: 1, maxItems: 10, items: objectSchema({ lotId: objectId, expectedPriceCents: price, quantity }) }, coupon: { type: "string" }, waitlistOfferId: objectId }, ["lines"]),
    objectSchema({ lotId: objectId, expectedPriceCents: price, quantity: { ...quantity, default: 1 }, coupon: { type: "string" }, waitlistOfferId: objectId }, ["lotId", "expectedPriceCents"]),
  ], allOf: [{ if: { required: ["waitlistOfferId"] }, then: { oneOf: [
    { required: ["lines"], properties: { lines: { maxItems: 1, items: { properties: { quantity: { const: 1 } } } } } },
    { required: ["lotId"], properties: { quantity: { const: 1 } } },
  ] } }], "x-runtime-validation": ["lib/ticketing/cart-rules.ts: distinct lots, total quantity <= 10, total price <= 99999999; services verify current prices, capacity, account and coupon.", "An optional waitlistOfferId accepts exactly one seat of the reserved lot. lib/ticketing/waitlist.ts and orders.ts verify recipient, marketplace mode, unexpired offer and price snapshot, then transfer the reservation atomically; retries resume the same matching order."] };
  if (path === "app/api/guest/events/[id]/ticket-coupon/route.ts" && method === "POST") result = { oneOf: [
    objectSchema({ code: { type: "string" }, lotId: objectId }), objectSchema({ code: { type: "string" }, lotIds: { type: "array", minItems: 1, maxItems: 10, uniqueItems: true, items: objectId } }),
  ], "x-runtime-validation": ["lib/ticketing/coupon-rules.ts and handler normalize coupon and lot IDs; active event, price and coupon limits are checked at runtime."] };
  if (path === "app/api/guest/events/[id]/ticket/route.ts" && method === "POST") result = { oneOf: [
    objectSchema({ action: { const: "issue" }, lotId: objectId, waitlistOfferId: objectId }, ["action", "lotId"]),
    objectSchema({ action: { enum: ["recover", "cancel"] }, ticketId: objectId }, ["action"]),
  ], "x-runtime-validation": ["lib/ticketing/service.ts verifies lot, event and current ticket holder; omitted ticketId uses the legacy holder lookup.", "Only issue accepts optional waitlistOfferId. The verified recipient and reserved free lot must match a live offer; acceptance and replay cannot allocate a second seat. recover and cancel reject waitlistOfferId."] };
  if (path === "app/api/organizador/eventos/[id]/ticket-check-in/route.ts" && method === "POST") result = objectSchema({ token: { type: "string", minLength: 43, maxLength: 43, pattern: "^CP1_[A-Za-z0-9_-]{38}[AEIMQUYcgkosw048]$", "x-runtime-validation": ["Token shape alone is not authorization; holder, issuance, event, permission and current ticket state are checked server-side."] } });
  if (path === "app/api/organizador/eventos/[id]/route.ts" && method === "PATCH") {
    const source = info("lib/event-schema.ts"), base = schema(source.declarations.get("EventUpdateSchema"), source).schema;
    result = { ...base, properties: { ...base.properties, benefitKind: { enum: ["monthly", "package"] }, confirmTicketChange: { type: "boolean" } }, "x-runtime-validation": [...base["x-runtime-validation"] ?? [], "Handler separates benefitKind and confirmTicketChange from event fields before parseEventUpdate; publication and financial rules stay in services."] };
  }
  if (path === "app/api/organizador/eventos/[id]/ticket-lots/route.ts" && ["POST", "PATCH"].includes(method)) {
    const fields = { name: { type: "string", minLength: 2, maxLength: 80 }, priceCents: price, capacity: { type: "integer", minimum: 1, maximum: 100000 }, maxPerBuyer: { ...quantity, default: 10 }, startsAt: { type: "string" }, endsAt: { type: "string" }, entryClosesAt: { type: ["string", "null"] }, predecessorLotId: { anyOf: [objectId, { type: "null" }] }, description: { type: "string", maxLength: 10000 }, descriptionRich: richDocument };
    const required = ["name", "priceCents", "capacity", "startsAt", "endsAt"];
    result = method === "POST" ? objectSchema(fields, required, true) : { oneOf: [objectSchema({ action: { const: "close" }, id: objectId }), objectSchema({ action: { const: "edit" }, id: objectId, ...fields }, ["action", "id", ...required], true)] };
    result["x-runtime-validation"] = ["lib/ticketing/lot-rules.ts validates parseable dates, startsAt < endsAt, future closing and entry >= closing; domain transaction checks editability, capacity and predecessor relationships."];
  }
  if (path === "app/api/organizador/eventos/[id]/ticket-review/route.ts" && method === "POST") result = objectSchema({ accepted: { const: true }, version: { const: 1 }, organizerDisplayName: { type: "string", minLength: 2, maxLength: 100 }, publicRules: { type: "string" }, publicRulesRich: richDocument, configUpdatedAt: { type: "string" }, ticketAppearance: { enum: ["classic", "night", "festival"], default: "classic" } }, ["accepted", "version", "organizerDisplayName", "publicRules", "configUpdatedAt"]);
  return result ? { ...result, "x-schema-source": "Reviewed manual validator in " + file } : null;
}
