import { parseInputJson } from "./input.mjs";
import { AsyncLocalStorage } from "node:async_hooks";
import { createHash, randomUUID } from "node:crypto";
import { isSameOriginMutation } from "./route.mjs";

const requestContext = new AsyncLocalStorage();
const methods = new Set(["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"]);
const kinds = new Set(["private", "public", "capability", "webhook", "cron", "callback", "asset", "delegated"]);
const mutation = method => !["GET", "HEAD", "OPTIONS"].includes(method);
const errors = {
  400: ["INVALID_BODY", "Revise os dados enviados."],
  401: ["UNAUTHENTICATED", "Entre na sua conta para continuar."],
  402: ["PAYMENT_REQUIRED", "Verifique o plano necessário para continuar."],
  403: ["FORBIDDEN", "Acesso não autorizado."],
  404: ["NOT_FOUND", "Recurso não encontrado."],
  405: ["METHOD_NOT_ALLOWED", "Método não permitido."],
  409: ["CONFLICT", "O recurso foi alterado. Atualize e tente novamente."],
  410: ["EXPIRED", "Este recurso não está mais disponível."],
  413: ["BODY_TOO_LARGE", "O conteúdo excede o limite permitido."],
  415: ["UNSUPPORTED_MEDIA_TYPE", "Confira o formato dos dados enviados."],
  422: ["INVALID_BODY", "Revise os dados enviados."],
  429: ["RATE_LIMITED", "Muitas tentativas. Aguarde antes de continuar."],
  500: ["INTERNAL", "Não foi possível concluir a solicitação."],
  502: ["UPSTREAM_UNAVAILABLE", "O serviço externo está temporariamente indisponível."],
  503: ["UNAVAILABLE", "Serviço temporariamente indisponível."],
  504: ["UPSTREAM_TIMEOUT", "O serviço externo não respondeu a tempo."],
};

class BoundaryError extends Error {
  constructor(status, code) { super(code ?? errors[status]?.[0] ?? "INTERNAL"); this.status = status; this.code = code; }
}

// Only a static operation label and server-generated request ID are logged. Do
// not pass raw exceptions, request URLs, credentials, bodies or personal data.
export function logApiError(operation) {
  const context = requestContext.getStore();
  console.error("api_request_failed", {
    requestId: context?.requestId ?? randomUUID(),
    operation: typeof operation === "string" && /^[a-zA-Z0-9 _:/.\[\]-]{1,120}$/.test(operation) ? operation : "api",
  });
}

export function apiRequestId() { return requestContext.getStore()?.requestId; }

function errorResponse(status, requestId, code, extraHeaders = {}) {
  const [fallbackCode, message] = errors[status] ?? errors[500];
  return Response.json({ code: code ?? fallbackCode, message, requestId }, { status, headers: extraHeaders });
}

/** Read the actual stream, not just Content-Length. Preserve bytes for signatures. */
export async function readContractBody(request, policy) {
  const maxBytes = policy.type === "none" ? 0 : policy.maxBytes;
  const length = request.headers.get("content-length");
  if (length !== null && !/^\d+$/.test(length)) throw new BoundaryError(400);
  if (length !== null && Number(length) > maxBytes) throw new BoundaryError(maxBytes === 0 ? 400 : 413);
  const type = request.headers.get("content-type") ?? "";
  if (policy.type === "json" && !/^application\/json(?:\s*;|\s*$)/i.test(type)) throw new BoundaryError(415);
  if (policy.type === "form" && !/^(application\/x-www-form-urlencoded|multipart\/form-data)(?:\s*;|\s*$)/i.test(type)) throw new BoundaryError(415);
  const reader = request.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > maxBytes) throw new BoundaryError(maxBytes === 0 ? 400 : 413);
        chunks.push(value);
      }
    } catch (error) {
      void reader.cancel().catch(() => {});
      throw error instanceof BoundaryError ? error : new BoundaryError(400);
    } finally { reader.releaseLock(); }
  }
  if (length !== null && Number(length) !== size) throw new BoundaryError(400);
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  if (policy.type === "json") {
    try { parseInputJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch { throw new BoundaryError(400); }
  }
  return bytes;
}

function fieldErrors(payload) {
  if (!Array.isArray(payload?.issues)) return undefined;
  const fields = {};
  for (const issue of payload.issues.slice(0, 50)) {
    if (!Array.isArray(issue?.path)) continue;
    const path = issue.path.filter(part => typeof part === "string" || Number.isSafeInteger(part)).join(".").slice(0, 120);
    if (path && !["__proto__", "prototype", "constructor"].includes(path)) fields[path] = ["Confira este campo."];
  }
  return Object.keys(fields).length ? fields : undefined;
}

async function finish(response, policy, requestId) {
  if (!(response instanceof Response)) throw new TypeError("API handler must return a Response");
  const headers = new Headers(response.headers);
  headers.set("X-Request-Id", requestId);
  headers.set("X-Content-Type-Options", "nosniff");
  if (policy.cache !== "preserve") headers.set("Cache-Control", "private, no-store");
  if (response.status === 429 && !headers.has("Retry-After")) headers.set("Retry-After", String(policy.rate?.seconds ?? 60));

  // Preserve cookies, redirects, binary bodies, SSE and upgrades. Successful
  // responses are never buffered or reserialized by this boundary.
  let result = response;
  if (response.status >= 400 && policy.response !== "preserve" && /\bapplication\/json\b/i.test(headers.get("content-type") ?? "")) {
    const [code, message] = errors[response.status] ?? errors[500];
    let payload;
    try { payload = await response.json(); } catch { payload = {}; }
    if (response.status >= 500) logApiError(policy.route);
    const safe = response.status >= 500 || !payload || typeof payload !== "object" || Array.isArray(payload) ? {} : payload;
    const output = {
      ...safe,
      code: typeof payload?.code === "string" && /^[A-Za-z][A-Za-z0-9_]{0,95}$/.test(payload.code) ? payload.code : code,
      message: typeof safe.message === "string" ? safe.message : message,
      ...(fieldErrors(safe) ? { fieldErrors: fieldErrors(safe) } : {}),
      requestId,
    };
    headers.delete("Content-Length");
    headers.delete("Content-Encoding");
    result = new response.constructor(JSON.stringify(output), { status: response.status, statusText: response.statusText, headers });
  } else {
    try {
      // Do not iterate/set existing Set-Cookie headers: multiple cookies must
      // remain separate header fields, including rotation and logout responses.
      result.headers.set("X-Request-Id", requestId);
      result.headers.set("X-Content-Type-Options", "nosniff");
      if (policy.cache !== "preserve") result.headers.set("Cache-Control", "private, no-store");
      if (response.status === 429 && !result.headers.has("Retry-After")) result.headers.set("Retry-After", String(policy.rate?.seconds ?? 60));
    }
    catch {
      if (response.status === 101) throw new TypeError("Upgrade response requires mutable headers");
      result = new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    }
  }
  // HEAD must never expose a body, including boundary/legacy error responses.
  return policy.method === "HEAD" && result.body ? new Response(null, { status: result.status, headers: result.headers }) : result;
}

/** Dependency injection is for the transport contract tests, not an auth bypass. */
export function createApiContract({ consumeRate, publicSubject = () => "shared" }) {
  if (typeof consumeRate !== "function") throw new TypeError("A durable rate limiter is required");
  return function withApiContract(policy, handler) {
    if (!methods.has(policy.method) || !kinds.has(policy.kind) || !/^\/api\/[A-Za-z0-9_\-\[\]/]+$/.test(policy.route) || typeof handler !== "function") throw new TypeError("Invalid API policy");
    if (policy.kind === "private" && typeof policy.authorize !== "function") throw new TypeError("Private API policy requires authorization");
    if (!["same-origin", "handler", "none"].includes(policy.origin)) throw new TypeError("Explicit origin policy is required");
    if (policy.kind === "private" && mutation(policy.method) && policy.origin !== "same-origin") throw new TypeError("Private mutations require same-origin");
    if (!policy.body || !["none", "json", "raw", "form"].includes(policy.body.type)) throw new TypeError("Explicit body policy is required");
    if (policy.body.type !== "none" && (!Number.isSafeInteger(policy.body.maxBytes) || policy.body.maxBytes < 1 || policy.body.maxBytes > 8 * 1024 * 1024)) throw new TypeError("Invalid request byte limit");
    if (!["handler", "none"].includes(policy.rate) && (!policy.rate || !Number.isSafeInteger(policy.rate.limit) || policy.rate.limit < 1 || !Number.isSafeInteger(policy.rate.seconds) || policy.rate.seconds < 1 || policy.rate.seconds > 86400)) throw new TypeError("Explicit rate policy is required");
    if ((["handler", "none"].includes(policy.rate) || policy.origin === "handler" || policy.kind === "delegated") && (typeof policy.reason !== "string" || policy.reason.length < 12)) throw new TypeError("Delegated protocol controls require a review reason");
    if (policy.kind === "private" && policy.rate === "none") throw new TypeError("Private APIs require rate limiting");
    const namespace = "api:" + createHash("sha256").update(policy.method + " " + policy.route).digest("hex");
    return async function apiHandler(request, context) {
      const requestId = requestContext.getStore()?.requestId ?? randomUUID();
      // Next dispatches implicit HEAD requests through the exported GET handler.
      const responsePolicy = request?.method === "HEAD" && policy.method === "GET" ? { ...policy, method: "HEAD" } : policy;
      return requestContext.run({ requestId }, async () => {
        let response;
        try {
          if (request.method !== policy.method && !(request.method === "HEAD" && policy.method === "GET")) throw new BoundaryError(405);
          if (policy.preflight) {
            const result = await policy.preflight(request, context);
            if (result instanceof Response) return await finish(result, responsePolicy, requestId);
          }
          let principal;
          if (policy.authorize) {
            try { principal = await policy.authorize(request, context); }
            catch { throw new BoundaryError(503); }
            if (principal instanceof Response) return await finish(principal, responsePolicy, requestId);
            if (!principal || typeof principal.subject !== "string" || !principal.subject) throw new BoundaryError(policy.unauthorizedStatus ?? 401);
          }
          if (policy.origin === "same-origin" && !isSameOriginMutation(request)) throw new BoundaryError(403, "INVALID_ORIGIN");
          if (typeof policy.rate === "object") {
            const subject = policy.rate.subject ? await policy.rate.subject(request, context) : principal?.subject ?? await publicSubject(request);
            if (typeof subject !== "string" || !subject || !await consumeRate(namespace, subject, policy.rate.limit, policy.rate.seconds)) throw new BoundaryError(429);
          }
          // Read even bodyless DELETE/POST streams: Next may expose an empty one.
          const bytes = await readContractBody(request, policy.body);
          // Next may proxy the request. Undici's private slots cannot be read
          // through that proxy, so rebuild from public fields and the bounded bytes.
          const boundedRequest = mutation(policy.method) && policy.body.type !== "none"
            ? new request.constructor(request.url, {
              method: request.method,
              headers: request.headers,
              body: bytes.byteLength ? bytes : null,
              signal: request.signal,
              cache: request.cache,
              credentials: request.credentials,
              mode: request.mode,
              redirect: request.redirect,
              referrer: request.referrer,
              referrerPolicy: request.referrerPolicy,
              integrity: request.integrity,
              keepalive: request.keepalive,
            })
            : request;
          response = await handler(boundedRequest, context);
        } catch (error) {
          const status = error instanceof BoundaryError ? error.status : 500;
          if (status >= 500) logApiError(policy.route);
          response = errorResponse(status, requestId, error instanceof BoundaryError ? error.code : undefined, status === 405 ? { Allow: policy.method === "GET" ? "GET, HEAD" : policy.method } : {});
        }
        try { return await finish(response, responsePolicy, requestId); }
        catch {
          logApiError(policy.route);
          return await finish(errorResponse(500, requestId), { ...responsePolicy, response: "preserve" }, requestId);
        }
      });
    };
  };
}
