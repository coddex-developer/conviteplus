import assert from "node:assert/strict";
import { test } from "node:test";
import nextServer from "next/server.js";
import { createApiContract, apiRequestId } from "../shared/http/contract.mjs";
import { defineRoute } from "../shared/http/route.mjs";

const { NextRequest, NextResponse } = nextServer;
const origin = "https://conviteplus.test";
const wrap = createApiContract({ consumeRate: async () => true });
const policy = { method: "GET", route: "/api/protocol-check", kind: "private", authorize: () => ({ subject: "fixture" }), body: { type: "none" }, origin: "none", rate: { limit: 10, seconds: 60 } };

test("the shared GET contract supports Next's implicit HEAD dispatch including errors", async () => {
  const success = wrap(policy, () => Response.json({ ok: true }));
  const head = await success(new NextRequest(origin, { method: "HEAD" }));
  assert.equal(head.status, 200); assert.equal(await head.text(), ""); assert.ok(head.headers.get("x-request-id"));
  const denied = wrap({ ...policy, authorize: () => null }, () => { throw Error("must not execute"); });
  const unauthorized = await denied(new NextRequest(origin, { method: "HEAD" }));
  assert.equal(unauthorized.status, 401); assert.equal(await unauthorized.text(), "");
});

test("the original private GET foundation also honors implicit HEAD", async () => {
  let executed = 0;
  const handler = defineRoute({ method: "GET", authorize: () => ({ subject: "fixture" }), rateLimit: () => true, execute: () => { executed++; return { ok: true }; } });
  const response = await handler(new Request(origin, { method: "HEAD" }));
  assert.equal(response.status, 200); assert.equal(await response.text(), ""); assert.equal(executed, 1);
});

test("nested signed-worker dispatch uses one server request ID through headers, error body and logs", async () => {
  const requestIds = [];
  const worker = wrap({ ...policy, route: "/api/cron/fixture" }, () => {
    requestIds.push(apiRequestId());
    return Response.json({ message: "unavailable" }, { status: 503 });
  });
  const outer = wrap({ ...policy, method: "POST", route: "/api/cron/dispatcher", kind: "cron", authorize: undefined, origin: "none", response: "preserve" }, async () => {
    requestIds.push(apiRequestId());
    return worker(new NextRequest(origin + "/api/cron/fixture"));
  });
  const response = await outer(new NextRequest(origin + "/api/cron/dispatcher", { method: "POST", headers: { "x-request-id": "attacker-request-id" } }));
  assert.equal(response.status, 503);
  const payload = await response.json();
  assert.equal(response.headers.get("x-request-id"), payload.requestId);
  assert.equal(requestIds[0], requestIds[1]);
  assert.notEqual(payload.requestId, "attacker-request-id");
});

test("NextResponse cookie issue/clear and immutable redirects survive transport normalization", async () => {
  const original = NextResponse.json({ authenticated: true }, { status: 201 });
  original.cookies.set("first", "issued", { httpOnly: true, secure: true, sameSite: "lax", path: "/" });
  original.cookies.set("second", "", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 0 });
  const cookieHandler = wrap(policy, () => original);
  const response = await cookieHandler(new NextRequest(origin));
  assert.equal(response, original); assert.equal(response.status, 201);
  assert.deepEqual(response.headers.getSetCookie().sort(), original.headers.getSetCookie().sort());
  assert.equal(response.cookies.get("first").value, "issued");
  assert.equal(response.cookies.get("second").value, "");
  assert.ok(response.headers.getSetCookie().some(cookie => cookie.includes("Max-Age=0")));
  const redirectHandler = wrap({ ...policy, response: "preserve" }, () => Response.redirect(origin + "/returned", 303));
  const redirect = await redirectHandler(new NextRequest(origin));
  assert.equal(redirect.status, 303); assert.equal(redirect.headers.get("location"), origin + "/returned");
  assert.ok(redirect.headers.get("x-request-id"));
});

test("streaming bytes are not consumed or recreated and error envelopes retain clearing cookies", async () => {
  let controller;
  const body = new ReadableStream({ start(value) { controller = value; } });
  const stream = new Response(body, { headers: { "content-type": "text/event-stream" } });
  const handler = wrap({ ...policy, response: "preserve" }, () => stream);
  const response = await handler(new NextRequest(origin));
  assert.equal(response, stream); assert.equal(response.bodyUsed, false);
  controller.enqueue(new TextEncoder().encode("data: ready\n\n")); controller.close();
  assert.equal(await response.text(), "data: ready\n\n");
  const failure = wrap(policy, () => {
    const answer = NextResponse.json({ code: "account_suspended", message: "Conta suspensa." }, { status: 403 });
    answer.cookies.set("session", "", { maxAge: 0, path: "/" }); return answer;
  });
  const failed = await failure(new NextRequest(origin));
  assert.equal(failed.status, 403); assert.deepEqual(failed.headers.getSetCookie(), ["session=; Path=/; Max-Age=0"]);
  assert.equal((await failed.json()).code, "account_suspended");
});
