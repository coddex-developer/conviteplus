import { requestSchemaForOperation } from "./api-request-schemas.mjs";
import ts from "typescript";
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";

export const HTTP_METHODS = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"];
const propertyName = node => node?.name && (ts.isIdentifier(node.name) || ts.isStringLiteral(node.name)) ? node.name.text : undefined;
const properties = node => ts.isObjectLiteralExpression(node ?? {}) ? new Map(node.properties.map(p => [propertyName(p), p.initializer ?? p])) : new Map();
const literal = node => ts.isStringLiteral(node ?? {}) || ts.isNumericLiteral(node ?? {}) ? (ts.isNumericLiteral(node) ? Number(node.text) : node.text) : undefined;
function descendants(node, predicate) {
  const out = [];
  function visit(n) { if (predicate(n)) out.push(n); ts.forEachChild(n, visit); }
  if (node) visit(node);
  return out;
}

// Resolve each exported method, including typed factory calls and handle aliases.
// Finding one wrapper somewhere in a file is insufficient to pass this gate.
export function inspectRoute(path, source) {
  const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
  const declarations = new Map(), exported = new Map();
  for (const statement of ast.statements) {
    const visible = statement.modifiers?.some(m => m.kind === ts.SyntaxKind.ExportKeyword);
    if (ts.isVariableStatement(statement)) for (const d of statement.declarationList.declarations) {
      if (ts.isIdentifier(d.name)) { declarations.set(d.name.text, d.initializer); if (visible && HTTP_METHODS.includes(d.name.text)) exported.set(d.name.text, d.initializer); }
    }
    if (ts.isFunctionDeclaration(statement) && statement.name) {
      declarations.set(statement.name.text, statement);
      if (visible && HTTP_METHODS.includes(statement.name.text)) exported.set(statement.name.text, statement);
    }
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) if (HTTP_METHODS.includes(element.name.text)) exported.set(element.name.text, element.propertyName ?? element.name);
    }
  }
  function resolve(node, seen = new Set()) {
    if (!node || seen.has(node)) return null;
    seen.add(node);
    if (ts.isIdentifier(node)) return resolve(declarations.get(node.text), seen);
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
      if (["withApiContract", "defineRoute"].includes(node.expression.text)) return node;
      const alias = resolve(declarations.get(node.expression.text), seen);
      if (alias) return alias;
    }
    for (const call of descendants(node, n => ts.isCallExpression(n))) {
      if (call === node) continue;
      const found = resolve(call, seen); if (found) return found;
    }
    return null;
  }
  const route = "/" + path.replace(/^app\//, "").replace(/\/route\.[jt]sx?$/, "");
  const operations = [...exported].sort(([a], [b]) => a.localeCompare(b)).map(([method, declaration]) => {
    const call = resolve(declaration);
    if (!call) return { method, covered: false, problem: "Exported method has no contract adapter" };
    const adapter = call.expression.text, config = properties(call.arguments[0]);
    const configuredMethod = literal(config.get("method"));
    const handler = adapter === "withApiContract" ? declarations.get(call.arguments[1]?.text) ?? call.arguments[1] : config.get("execute");
    const handlerSource = handler?.getText(ast) ?? "", authSource = config.get("authorize")?.getText(ast) ?? "";
    const body = properties(config.get("body")), rate = properties(config.get("rate"));
    const rateCall = descendants(config.get("rateLimit"), n => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "rateLimit")[0];
    const foundation = adapter === "defineRoute", mutates = ["POST", "PUT", "PATCH", "DELETE"].includes(method);
    const roleText = authSource + handlerSource;
    const role = /getAdminSession|authorizeAdminRoute|adminAuthorizationError/.test(roleText) ? "admin" : /getOrganizerScope/.test(roleText) ? "organizer" : /getGuestSessionIdentity/.test(roleText) ? "guest" : /getSupportViewer/.test(roleText) ? "support" : null;
    const validators = descendants(handler, n => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && ["safeParse", "parse"].includes(n.expression.name.text)).map(n => n.expression.expression.getText(ast));
    if (config.get("schema")) validators.push(config.get("schema").getText(ast));
    const maxNode = foundation ? config.get("maxBytes") : body.get("maxBytes");
    let maxBytes = literal(maxNode);
    if (maxBytes === undefined && maxNode && ts.isIdentifier(maxNode)) maxBytes = literal(declarations.get(maxNode.text));
    const operation = {
      method, adapter, covered: configuredMethod === method,
      kind: foundation ? "private" : literal(config.get("kind")), role,
      authorization: config.has("authorize") ? "before-body" : "handler-protocol", preflight: config.has("preflight"),
      origin: foundation ? (mutates ? "same-origin" : "none") : literal(config.get("origin")),
      body: foundation ? (!mutates || literal(config.get("bodyMode")) === "none" ? "none" : "json") : literal(body.get("type")),
      maxBytes: foundation && mutates && literal(config.get("bodyMode")) !== "none" ? maxBytes ?? 2048 : maxBytes ?? null,
      rate: foundation ? { limit: literal(rateCall?.arguments[2]) ?? null, seconds: literal(rateCall?.arguments[3]) ?? null }
        : rate.size ? { limit: literal(rate.get("limit")), seconds: literal(rate.get("seconds")), subject: rate.has("subject") ? "custom" : config.has("authorize") ? "authenticated-subject" : "trusted-platform-ip-or-shared" } : literal(config.get("rate")),
      response: literal(config.get("response")) ?? "json", cache: literal(config.get("cache")) ?? "private", reason: literal(config.get("reason")) ?? null,
      validators: [...new Set(validators)].sort(),
      queryParameters: [...new Set(descendants(handler, n => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && n.expression.name.text === "get" && /searchParams$/.test(n.expression.expression.getText(ast))).map(n => literal(n.arguments[0])).filter(v => typeof v === "string"))].sort(),
      statuses: [...new Set([...(foundation ? [200] : []), ...descendants(handler, n => ts.isPropertyAssignment(n) && propertyName(n) === "status").map(n => literal(n.initializer)).filter(v => Number.isInteger(v) && v >= 100 && v < 600)])].sort((a,b) => a-b), source: path,
    };
    if (!foundation && literal(config.get("route")) !== route) { operation.covered = false; operation.problem = "Policy route does not match route file"; }
    if (configuredMethod !== method) operation.problem = "Adapter method does not match exported method";
    if (!operation.kind || !operation.body || !operation.origin || !operation.rate || (operation.body !== "none" && (!Number.isInteger(operation.maxBytes) || operation.maxBytes < 1))) { operation.covered = false; operation.problem = "Incomplete or unresolvable method policy"; }
    if (["handler", "none"].includes(operation.rate) && !operation.reason) { operation.covered = false; operation.problem = "Delegated rate requires a review reason"; }
    return operation;
  });
  return { path, route, methods: [...exported.keys()].sort(), covered: operations.length > 0 && operations.every(o => o.covered), operations };
}

export async function scanApiRoutes(root = "app/api") {
  const paths = [];
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, e.name);
      if (e.isDirectory()) await walk(path);
      else if (e.isFile() && /^route\.[jt]sx?$/.test(e.name)) paths.push(path);
    }
  }
  await walk(root);
  return Promise.all(paths.sort().map(async path => inspectRoute(path, await readFile(path, "utf8"))));
}

export function apiOpenApi(routes) {
  const sessions = roles => roles.map(role => ({ [role + "Session"]: [] }));
  function securityFor(row, op) {
    if (row.route === "/api/cron/ticket-qstash") return [{ qstashSignature: [] }];
    if (op.kind === "cron") return [{ cronBearer: [] }];
    if (op.kind === "webhook") return [{ mercadoPagoSignature: [] }];
    if (row.route === "/api/ticket-marketplace/orders/[id]/reconcile") return sessions(["admin", "organizer", "guest"]);
    if (row.route === "/api/ticket-marketplace/orders/[id]/refund") return sessions(["organizer", "guest"]);
    if (row.route === "/api/ticket-marketplace/export") return sessions(["admin", "organizer"]);
    if (row.route === "/api/organizador/ticket-marketplace/callback") return sessions(["organizer"]);
    if (row.route === "/api/organizador/checkout/[orderId]/retorno") return [...sessions(["organizer"]), { checkoutReturnToken: [] }];
    if (row.route === "/api/rsvp/[eventId]/invitation") return [{ invitationToken: [] }];
    if (row.route === "/api/rsvp/[eventId]/presentes" && op.method === "GET") return [...sessions(["guest"]), { invitationToken: [] }];
    if (row.route === "/api/rsvp/[eventId]" && op.method === "POST") return [...sessions(["guest"]), {}];
    if (row.route === "/api/atendimento" || row.route === "/api/profile/switch") return sessions(["organizer", "guest"]);
    if (row.route.startsWith("/api/notification-center")) return sessions(["admin", "organizer", "guest"]);
    if (["private", "delegated"].includes(op.kind) && op.role) return sessions(op.role === "support" ? ["admin", "organizer", "guest"] : [op.role]);
    return [];
  }
  const document = {
    openapi: "3.1.0", info: { title: "ConvitePlus HTTP API", version: "3.0.0", description: "Generated per-method transport contract. Domain validators and resource authorization remain in the linked source; x-validation-source identifies their constraints. Legacy success representations, cookies and protocol responses are preserved. Implicit HEAD and OPTIONS follow Next.js semantics." },
    servers: [{ url: "/" }], paths: {},
    components: {
      securitySchemes: {
        ...Object.fromEntries(["admin", "organizer", "guest"].map(role => [role + "Session", { type: "apiKey", in: "cookie", name: "conviteplus_" + role + "_session" }])),
        cronBearer: { type: "http", scheme: "bearer", description: "The route-specific CRON_SECRET or TICKETING_CRON_SECRET bearer credential." },
        mercadoPagoSignature: { type: "apiKey", in: "header", name: "x-signature", description: "HMAC proof over provider resource ID, x-request-id and timestamp; the key alone is insufficient without a valid signature." },
        qstashSignature: { type: "apiKey", in: "header", name: "Upstash-Signature", description: "QStash JWT signature over the exact original request body, verified with configured signing keys." },
        invitationToken: { type: "apiKey", in: "header", name: "X-Invitation-Token", description: "Valid signed or stored individual invitation proof, subject to event publication, recipient and expiry checks." },
        checkoutReturnToken: { type: "apiKey", in: "query", name: "return_token", description: "Single-use checkout return proof, revalidated against the order, active organizer and organization membership." },
      },
      schemas: { ApiError: { type: "object", required: ["code", "message", "requestId"], properties: { code: { type: "string" }, message: { type: "string" }, requestId: { type: "string", format: "uuid" }, fieldErrors: { type: "object", additionalProperties: { type: "array", items: { type: "string" } } } }, additionalProperties: true } },
    },
  };
  for (const row of routes) {
    const path = row.route.replace(/\[([^\]]+)\]/g, "{$1}"), item = {}, methods = new Set(row.methods);
    const idSuffix = row.route.slice(5).replace(/[^A-Za-z0-9]+/g, "_").replace(/_$/, "");
    for (const op of row.operations) {
      const signedJson = row.route.includes("/webhook/") || row.route === "/api/cron/ticket-qstash";
      const mediaTypes = op.body === "json" || signedJson ? ["application/json"] : op.body === "form" ? ["multipart/form-data", "application/x-www-form-urlencoded"] : ["application/octet-stream"];
      const inputSchema = op.body === "json" ? requestSchemaForOperation(op.source, op.method) : null;
      const body = op.body === "none" ? undefined : { required: op.body === "json" || op.body === "form", content: Object.fromEntries(mediaTypes.map(type => [type, { schema: inputSchema ?? { "x-runtime-validation": ["Raw protocol or manual input; consult x-validation-source and x-source."] }, "x-max-bytes": op.maxBytes }])) };
      const statuses = new Set([...op.statuses, 400, 405, 500]);
      if (op.authorization === "before-body") { statuses.add(401); statuses.add(503); }
      if (op.origin === "same-origin") statuses.add(403);
      if (typeof op.rate === "object") statuses.add(429);
      if (op.body !== "none") { statuses.add(413); if (op.body !== "raw") statuses.add(415); }
      if (![...statuses].some(s => s >= 200 && s < 400)) statuses.add(200);
      const queryParameters = op.queryParameters.map(name => ({ name, in: "query", required: false, schema: { type: "string" }, description: "Validated by the linked handler; pagination formats are in docs/api-inventory.md." }));
      if (row.route.startsWith("/api/notification-center")) {
        const roleIndex = queryParameters.findIndex(parameter => parameter.name === "role");
        if (roleIndex >= 0) queryParameters.splice(roleIndex, 1);
        queryParameters.unshift({ name: "role", in: "query", required: true, schema: { type: "string", enum: ["admin", "organizer", "guest"] }, description: "Selects the matching authenticated session; it never grants a role." });
      }
      item[op.method.toLowerCase()] = {
        operationId: op.method.toLowerCase() + "_" + idSuffix, tags: [row.route.split("/")[2]], summary: op.method + " " + row.route,
        description: op.reason ?? "Session and resource checks are enforced by the route and domain services.",
        security: securityFor(row, op),
        parameters: [...[...path.matchAll(/\{([^}]+)\}/g)].map(m => ({ name: m[1], in: "path", required: true, schema: { type: "string" } })), ...queryParameters],
        ...(body ? { requestBody: body } : {}),
        responses: Object.fromEntries([...statuses].sort((a,b) => a-b).map(status => [String(status), {
          description: status >= 400 ? (op.response === "preserve" ? "Protocol error with original representation." : "Error with stable code, safe message and request ID; domain fields preserved.") : "Existing success representation, status and cookies are preserved.",
          headers: { "X-Request-Id": { schema: { type: "string", format: "uuid" } }, ...(status === 429 ? { "Retry-After": { schema: { type: "integer", minimum: 1 } } } : {}) },
          ...(status >= 400 && op.response !== "preserve" && op.method !== "HEAD" ? { content: { "application/json": { schema: { $ref: "#/components/schemas/ApiError" } } } } : {}),
        }])),
        "x-source": op.source, "x-validation-source": op.validators, "x-access-policy": op.kind, "x-authorization": op.authorization,
        "x-origin-policy": op.origin, "x-rate-limit": op.rate, "x-body-limit-bytes": op.maxBytes, "x-response-preservation": op.response,
      };
    }
    if (methods.has("GET") && !methods.has("HEAD")) {
      const head = structuredClone(item.get);
      for (const response of Object.values(head.responses)) delete response.content;
      delete head.requestBody;
      item.head = { ...head, operationId: "head_" + idSuffix, summary: "HEAD " + row.route, "x-implicit-next-method": true, description: "GET authorization and domain checks, with no response body." };
    }
    if (!methods.has("OPTIONS")) item.options = { operationId: "options_" + idSuffix, summary: "OPTIONS " + row.route, "x-implicit-next-method": true, security: [], responses: { "204": { description: "Next.js automatic OPTIONS response.", headers: { Allow: { schema: { type: "string" } } } } } };
    document.paths[path] = item;
  }
  return document;
}
