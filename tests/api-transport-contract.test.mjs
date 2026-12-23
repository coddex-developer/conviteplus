import assert from "node:assert/strict";
import { test } from "vitest";
import nextServer from "next/server.js";
import nextReflect from "next/dist/server/web/spec-extension/adapters/reflect.js";
import { createApiContract, apiRequestId } from "../shared/http/contract.mjs";

const { NextRequest, NextResponse } = nextServer;
const { ReflectAdapter } = nextReflect;
const origin = "https://example.invalid";
const request = (body = { value: "test" }, options = {}) => new NextRequest(origin + "/api/test", {
  method: "POST", headers: { origin, "content-type": "application/json", cookie: "session=fixture", ...options.headers },
  ...options, body: typeof body === "string" ? body : JSON.stringify(body),
});
const base = {
  route: "/api/test", method: "POST", kind: "private", authorize: () => ({ subject: "user" }),
  body: { type: "json", maxBytes: 64 }, origin: "same-origin", rate: { limit: 3, seconds: 60 },
};

// App Route's proxyNextRequest uses this installed adapter for its getters,
// including constructor. A plain NextRequest misses Undici's proxy brand check.
const nextRequestProxy = input => new Proxy(input, {
  get: (target, property) => ReflectAdapter.get(target, property, target),
});

test("proxied NextRequests preserve transport metadata, cookies, JSON and cancellation", async () => {
  const contract = createApiContract({ consumeRate: async () => true });
  const metadata = {
    cache: "no-store", credentials: "include", mode: "same-origin", redirect: "manual",
    referrer: origin + "/entrar", referrerPolicy: "same-origin", integrity: "sha256-fixture", keepalive: true,
  };
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const controller = new AbortController();
    const url = origin + "/api/test?next=%2Forganizador&tag=one&tag=two";
    const payload = { value: "ação sintética" };
    const input = nextRequestProxy(new NextRequest(url, {
      ...metadata, method, signal: controller.signal,
      headers: { origin, "content-type": "application/json", cookie: "session=fixture", "x-signature": "signed-fixture" },
      body: JSON.stringify(payload),
    }));
    let received;
    const handler = contract({ ...base, method }, async req => {
      received = req;
      assert.equal(req.method, method);
      assert.equal(req.url, url);
      assert.equal(req.nextUrl.searchParams.get("next"), "/organizador");
      assert.deepEqual(req.nextUrl.searchParams.getAll("tag"), ["one", "two"]);
      assert.equal(req.headers.get("origin"), origin);
      assert.equal(req.headers.get("content-type"), "application/json");
      assert.equal(req.headers.get("x-signature"), "signed-fixture");
      assert.equal(req.cookies.get("session").value, "fixture");
      for (const [key, value] of Object.entries(metadata)) assert.equal(req[key], value, key);
      assert.deepEqual(await req.json(), payload);
      const response = NextResponse.json({ saved: true }, { status: 201 });
      response.cookies.set("session", "rotated", { httpOnly: true, secure: true, sameSite: "strict" });
      return response;
    });
    const response = await handler(input);
    assert.ok(received, "the proxied request must reach the handler");
    assert.equal(response.status, 201);
    assert.deepEqual(await response.json(), { saved: true });
    assert.equal(response.cookies.get("session").value, "rotated");
    assert.equal(received.signal.aborted, false);
    const reason = new Error("Synthetic client cancellation");
    controller.abort(reason);
    assert.equal(received.signal.aborted, true);
    assert.equal(received.signal.reason, reason);
  }
});

test("proxied requests retain origin, byte limits and JSON validation before the handler", async () => {
  let writes = 0;
  const handler = createApiContract({ consumeRate: () => true })(base, () => { writes++; return Response.json({ saved: true }); });
  for (const [input, status] of [
    [request({}, { headers: { origin: "https://foreign.invalid", "content-type": "application/json" } }), 403],
    [request({}, { headers: { origin, "content-type": "text/plain" } }), 415],
    [request("{"), 400],
    [request({ value: "á".repeat(40) }), 413],
    [request("{}", { headers: { origin, "content-type": "application/json", "content-length": "1" } }), 400],
  ]) assert.equal((await handler(nextRequestProxy(input))).status, status);
  assert.equal(writes, 0);
});

test("transport authenticates before body, limits before writes, and preserves NextRequest and 201 cookies", async () => {
  const order = [];
  const contract = createApiContract({ consumeRate: async () => { order.push("rate"); return true; } });
  const handler = contract({ ...base, authorize: () => { order.push("auth"); return { subject: "user" }; } }, async req => {
    order.push("write");
    assert.equal(req.nextUrl.origin, origin);
    assert.equal(req.cookies.get("session").value, "fixture");
    assert.deepEqual(await req.json(), { value: "test" });
    const response = NextResponse.json({ saved: true }, { status: 201 });
    response.cookies.set("session", "rotated", { httpOnly: true });
    return response;
  });
  const response = await handler(request());
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { saved: true });
  assert.match(response.headers.get("set-cookie"), /session=rotated.*HttpOnly/);
  assert.match(response.headers.get("x-request-id"), /^[0-9a-f-]{36}$/);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(order, ["auth", "rate", "write"]);
  const deny = contract({ ...base, authorize: () => null }, () => { throw Error("must not execute"); });
  assert.equal((await deny(request("{bad"))).status, 401);
});

test("cross-origin, invalid media, oversized and malformed streams never execute business writes", async () => {
  let writes = 0;
  const contract = createApiContract({ consumeRate: () => true });
  const handler = contract(base, () => { writes++; return Response.json({ saved: true }); });
  assert.equal((await handler(request({}, { headers: { origin: "https://foreign.invalid", "content-type": "application/json" } }))).status, 403);
  assert.equal((await handler(request({}, { headers: { origin, "content-type": "text/plain" } }))).status, 415);
  assert.equal((await handler(request("{"))).status, 400);
  assert.equal((await handler(request({ value: "á".repeat(40) }))).status, 413);
  const stream = new NextRequest(origin + "/api/test", {
    method: "POST", headers: { origin, "content-type": "application/json" }, duplex: "half",
    body: new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(65)); controller.close(); } }),
  });
  assert.equal((await handler(stream)).status, 413);
  const invalidUtf8 = new NextRequest(origin + "/api/test", { method: "POST", headers: { origin, "content-type": "application/json" }, body: new Uint8Array([34, 255, 34]) });
  assert.equal((await handler(invalidUtf8)).status, 400);
  assert.equal(writes, 0);
});

test("bodyless actions accept empty streams and reject bytes, even with a false length header", async () => {
  const contract = createApiContract({ consumeRate: () => true });
  const handler = contract({ ...base, method: "DELETE", body: { type: "none" } }, () => new Response(null, { status: 204 }));
  const empty = new NextRequest(origin + "/api/test", { method: "DELETE", headers: { origin }, duplex: "half", body: new ReadableStream({ start(c) { c.close(); } }) });
  assert.equal((await handler(empty)).status, 204);
  const nonempty = new NextRequest(origin + "/api/test", { method: "DELETE", headers: { origin, "content-length": "0" }, body: "x" });
  assert.equal((await handler(nonempty)).status, 400);
});

test("raw webhook bytes, signature headers, callbacks and binary responses stay intact", async () => {
  const contract = createApiContract({ consumeRate: () => true });
  const raw = " { \"id\" : 1 }\n";
  const handler = contract({ ...base, kind: "webhook", authorize: undefined, origin: "none", rate: "handler", reason: "Signature and provider retry protocol remain in the handler", body: { type: "raw", maxBytes: 128 } }, async req => {
    assert.equal(req.headers.get("x-signature"), "signed-fixture");
    assert.equal(await req.text(), raw);
    return new Response(null, { status: 204 });
  });
  assert.equal((await handler(nextRequestProxy(request(raw, { headers: { "x-signature": "signed-fixture" } })))).status, 204);
  const callback = contract({ ...base, method: "GET", kind: "callback", authorize: undefined, origin: "none", body: { type: "none" }, rate: "none", reason: "Callback consumes single-use state and preserves browser cookies" }, () => {
    const response = NextResponse.redirect(origin + "/home");
    response.cookies.set("session", "test", { httpOnly: true });
    return response;
  });
  const redirected = await callback(new NextRequest(origin));
  assert.equal(redirected.status, 307);
  assert.equal(redirected.headers.get("location"), origin + "/home");
  assert.match(redirected.headers.get("set-cookie"), /session=test/);
  const binary = new Uint8Array([0, 1, 255, 100]);
  const download = contract({ ...base, method: "GET", body: { type: "none" }, origin: "none" }, () => new Response(binary, { headers: { "Content-Type": "application/vnd.apple.pkpass", "Content-Disposition": "attachment; filename=ticket.pkpass" } }));
  const result = await download(new NextRequest(origin));
  assert.deepEqual(new Uint8Array(await result.arrayBuffer()), binary);
  assert.match(result.headers.get("content-disposition"), /ticket.pkpass/);
});

test("error contracts preserve safe domain extensions, sanitize server errors, and return Retry-After", async () => {
  const contract = createApiContract({ consumeRate: () => true });
  const conflict = contract(base, () => NextResponse.json({ code: "MONTHLY_PLAN_REQUIRED", message: "Plano mensal necessário.", requiredPeopleCapacity: 250 }, { status: 402 }));
  const data = await (await conflict(request())).json();
  assert.equal(data.code, "MONTHLY_PLAN_REQUIRED");
  assert.equal(data.requiredPeopleCapacity, 250);
  assert.ok(data.requestId);
  const fail = contract(base, () => NextResponse.json({ message: "mongodb://private", stack: "secret", error: "credential" }, { status: 503 }));
  const failed = await fail(request());
  const text = await failed.text();
  assert.doesNotMatch(text, /private|credential|secret/);
  assert.equal(JSON.parse(text).code, "UNAVAILABLE");
  const limited = createApiContract({ consumeRate: () => false })(base, () => { throw Error("no write"); });
  const limit = await limited(request());
  assert.equal(limit.status, 429);
  assert.equal(limit.headers.get("retry-after"), "60");
});

test("request IDs stay separate under concurrency and feature gates preserve disabled404 before auth", async () => {
  const contract = createApiContract({ consumeRate: () => true });
  const ids = [];
  const handler = contract(base, async () => { await new Promise(resolve => setTimeout(resolve, 1)); ids.push(apiRequestId()); return Response.json({ ok: true }); });
  const results = await Promise.all(Array.from({ length: 8 }, () => handler(request())));
  assert.equal(new Set(ids).size, 8);
  assert.deepEqual(new Set(results.map(r => r.headers.get("x-request-id"))), new Set(ids));
  let auth = 0;
  const gated = contract({ ...base, preflight: () => Response.json({ message: "Disabled" }, { status: 404 }), authorize: () => { auth++; return null; } }, () => { throw Error("not run"); });
  assert.equal((await gated(request("malformed"))).status, 404);
  assert.equal(auth, 0);
});

test("HEAD has no error body, methods are enforced, and invalid security policy fails at setup", async () => {
  const contract = createApiContract({ consumeRate: () => true });
  const handler = contract({ ...base, method: "HEAD", body: { type: "none" }, origin: "none", authorize: () => null }, () => Response.json({}));
  const response = await handler(new NextRequest(origin, { method: "HEAD" }));
  assert.equal(response.status, 401);
  assert.equal(await response.text(), "");
  const method = await contract(base, () => Response.json({}))(new NextRequest(origin));
  assert.equal(method.status, 405);
  assert.equal(method.headers.get("allow"), "POST");
  assert.throws(() => contract({ ...base, authorize: undefined }, () => Response.json({})), /authorization/);
  assert.throws(() => contract({ ...base, origin: "none" }, () => Response.json({})), /same-origin/);
  assert.throws(() => contract({ ...base, rate: "none", reason: "none" }, () => Response.json({})), /reason/);
});

test("JSON boundaries reject unsafe structure and active destinations before execution", async () => {
  const { readBoundedJson } = await import("../shared/http/route.mjs");
  const { readSmallJson } = await import("../lib/ticketing/request-body");
  const contract = createApiContract({ consumeRate: async () => true });
  let calls = 0;
  const post = contract({ ...base, body: { type: "json", maxBytes: 2048 } }, async req => {
    calls++;
    return Response.json(await req.json());
  });
  for (const body of [
    '{"answers":[{"$eq":"test"}]}', '{"a.b":1}', '{"a":{"__proto__":true}}',
    '{"constructor":{}}', '{"prototype":1}', '{"a\\u0000b":1}', '{"\\u0024set":{}}',
    '{"button":{"href":" JaVa\\tScript:test"}}', '{"locationUrl":"data:text/html,test"}',
    '{"href":"\\u0001javascript:test"}', '{"attrs":{"src":"data:image/svg+xml,test"}}', "[".repeat(50)+"0"+"]".repeat(50),
  ]) {
    assert.equal((await post(request(body))).status, 400);
    await assert.rejects(readBoundedJson(request(body), 2048), { code: "INVALID_BODY" });
    assert.equal(await readSmallJson(request(body)), null);
  }
  assert.equal(calls, 0);
  const valid = { name: "D'Ávila", text: "SELECT R$ 50 < 100", password: "$abc.'<>", url: "https://example.org/a.b" };
  assert.deepEqual(await (await post(request(valid))).json(), valid);
  assert.equal(calls, 1);
});
