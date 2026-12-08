import { contractTestDependencies } from "./helpers/api-contract.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import ts from "typescript";

const loadPackage = createRequire(import.meta.url);

function loadSource(filename, dependencies = {}) {
  dependencies = { "@/shared/http/contract": contractTestDependencies(), ...dependencies };
  const source = readFileSync(new URL(`../${filename}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  const mod = { exports: {} };
  const resolve = (name) => Object.hasOwn(dependencies, name) ? dependencies[name] : loadPackage(name);
  Function("require", "module", "exports", outputText)(resolve, mod, mod.exports);
  return mod.exports;
}

process.env.JWT_SECRET = "x".repeat(40);
const origin = "https://conviteplus.test";
const user = "507f1f77bcf86cd799439010";
const shared = loadSource("lib/email-brand-shared.ts");
const layout = loadSource("lib/notifications/layout.ts", { "@/lib/email-brand-shared": shared });

function memoryOutbox(rows) {
  let counter = 0;
  const matches = (row, filter) => Object.entries(filter).every(([key, value]) => {
    if (key === "$or") return value.some((branch) => matches(row, branch));
    if (value && typeof value === "object" && !(value instanceof Date)) {
      if ("$lte" in value) return row[key] <= value.$lte;
      if ("$lt" in value) return row[key] < value.$lt;
      if ("$gte" in value) return row[key] >= value.$gte;
      if ("$gt" in value) return row[key] > value.$gt;
      return true;
    }
    return row[key] === value;
  });
  return {
    rows,
    model: {
      init:async()=>{},
      findOne: filter=>({select:()=>({lean:async()=>rows.find(row=>matches(row,filter))??null})}),
      updateOne: async (filter, update) => {
        const found = rows.find((row) => matches(row,filter));
        if (filter.dedupeKey) {
          if (found) return { upsertedCount: 0 };
          rows.push({ _id: `n${++counter}`, attempts: 0, ...update.$setOnInsert, dedupeKey: filter.dedupeKey });
          return { upsertedCount: 1 };
        }
        if (found) Object.assign(found, update.$set);
        return { upsertedCount: 0, matchedCount:found?1:0 };
      },
      findOneAndUpdate: (filter, update) => ({
        lean: async () => {
          const row = rows.find((candidate) => matches(candidate, filter));
          if (!row) return null;
          Object.assign(row, update.$set);
          row.attempts += update.$inc?.attempts ?? 0;
          return { ...row };
        },
      }),
      find: (filter) => ({ select: () => ({ lean: async () => rows.filter((row) => matches(row, filter)) }) }),
    },
  };
}

function engine({ rows = [], revalidate, user: userDoc = { login: "org@example.com", marketingOptOutAt: null }, smtp, sendError, recipientStillActive = true } = {}) {
  const outbox = memoryOutbox(rows);
  const sent = [];
  const catalog = {
    NOTIFICATION_CATALOG: {
      welcome: { label: "x", category: "transactional", essential: false, defaultEnabled: true, defaultDelayMinutes: 0, render: () => ({ subject: "Olá", heading: "Oi", paragraphs: ["Texto"] }), revalidate },
      promo: { label: "y", category: "commercial", essential: false, defaultEnabled: true, defaultDelayMinutes: 0, render: () => ({ subject: "Volte", heading: "Volte", paragraphs: ["Texto"], ctaLabel: "Abrir", ctaPath: "/organizador" }) },
      money: { label: "z", category: "transactional", essential: true, defaultEnabled: true, defaultDelayMinutes: 0, render: () => ({ subject: "Pago", heading: "Pago", paragraphs: ["Texto"] }) },
    },
  };
  const lib = loadSource("lib/notifications/outbox.ts", {
    "@/lib/admin-settings": { getSmtpSettings: async () => smtp ?? { host: "h", port: 465, username: "u", password: "p", enabled: true } },
    "@/lib/email-brand": { resolveBrandOrigin: async () => origin },
    "@/lib/mercado-pago": { mercadoPagoActiveMode: async () => "production" },
    "@/lib/mongodb": async () => {},
    "@/lib/db-transaction": { withDbTransaction: async work => work({ fixtureTransaction: true }) },
    "@/lib/notifications/catalog": catalog,
    "@/lib/notifications/layout": layout,
    "@/lib/notifications/unsubscribe": loadSource("lib/notifications/unsubscribe.ts"),
    "@/lib/smtp": {
      describeSmtpError: () => "falha",
      isSmtpConfigured: (config) => Boolean(config.host),
      sendNotificationEmail: async (_config, message) => {
        if (sendError) throw sendError;
        sent.push(message);
        return { messageId: "<id@test>" };
      },
    },
    "@/models/NotificationOutboxDB": outbox.model,
    "@/models/NotificationSettingDB": { find: () => ({ lean: async () => [] }) },
    "@/models/UserDB": { findOne: () => ({ select: () => ({ lean: async () => userDoc }) }), exists: async () => Boolean(userDoc) && recipientStillActive, updateOne:async()=>({matchedCount:userDoc ? 1 : 0}) },
    "@/models/OrganizationDB":{exists:async()=>true}, "@/models/OrganizationMemberDB":{exists:async()=>true},
  });
  return { lib, rows: outbox.rows, sent };
}

const due = (extra = {}) => ({ _id: "r1", type: "welcome", category: "transactional", mode:"production", status: "scheduled", recipientUserId: user, nextAttemptAt: new Date(0), attempts: 0, sendStartedAt: null, payload: {}, ...extra });

test("enqueue is idempotent per business event and skips disabled automations", async () => {
  const { lib, rows } = engine();
  const input = { type: "welcome", recipientUserId: user, dedupeKey: "welcome:1", mode: "production" };
  assert.equal(await lib.enqueueNotification(input), true);
  assert.equal(await lib.enqueueNotification(input), false);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].dedupeKey, `production:${user}:welcome:1`);
  assert.equal(await lib.enqueueNotification({...input,mode:"test"}),false);
  await assert.rejects(lib.enqueueNotification({ ...input, type: "unknown", dedupeKey: "x" }), /desconhecida/);
});

test("deleted recipients cannot enqueue new personal payloads and revoked recipients cannot send", async () => {
  const deleted = engine({ user: null });
  assert.equal(await deleted.lib.enqueueNotification({ type: "welcome", recipientUserId: user, dedupeKey: "deleted", payload: { name: "Private" } }), false);
  assert.equal(deleted.rows.length, 0);
  const revoked = engine({ rows: [due({ payload: { name: "Private" } })], recipientStillActive: false });
  await revoked.lib.processOutbox();
  assert.equal(revoked.sent.length, 0);
  assert.equal(revoked.rows[0].status, "suppressed");
  assert.deepEqual(revoked.rows[0].payload, {});
});

test("worker sends accepted mail with the shared layout and records the SMTP message id", async () => {
  const { lib, rows, sent } = engine({ rows: [due()] });
  await lib.processOutbox({ now: new Date(10_000) });
  assert.equal(rows[0].status, "accepted");
  assert.equal(rows[0].messageId, "<id@test>");
  assert.equal(sent.length, 1);
  assert.ok(sent[0].html.includes("<!--conviteplus-logo-->"), "layout reserves the official logo slot");
  assert.ok(!sent[0].html.includes("Deixar de receber"), "transactional mail has no marketing unsubscribe");
});

test("revalidation cancels stale automations before sending", async () => {
  const { lib, rows, sent } = engine({ rows: [due()], revalidate: async () => ({ action: "cancel", reason: "Convite já criado" }) });
  await lib.processOutbox();
  assert.equal(rows[0].status, "cancelled");
  assert.equal(rows[0].reason, "Convite já criado");
  assert.equal(sent.length, 0);
});

test("commercial mail respects opt-out, includes unsubscribe and honors the frequency gap", async () => {
  const optedOut = engine({ rows: [due({ type: "promo", category: "commercial" })], user: { login: "a@b.co", marketingOptOutAt: new Date() } });
  await optedOut.lib.processOutbox();
  assert.equal(optedOut.rows[0].status, "suppressed");
  assert.equal(optedOut.sent.length, 0);

  const ok = engine({ rows: [due({ type: "promo", category: "commercial" })] });
  await ok.lib.processOutbox();
  assert.equal(ok.rows[0].status, "accepted");
  assert.match(ok.sent[0].html, /api\/notificacoes\/descadastrar\?token=/);

  const recent = engine({ rows: [due({ type: "promo", category: "commercial" }), due({ _id: "old", status: "accepted", category: "commercial", sentAt: new Date(Date.now() - 3600_000), nextAttemptAt: new Date(Date.now() + 1e9) })] });
  await recent.lib.processOutbox({ now: new Date() });
  assert.equal(recent.rows[0].status, "scheduled");
  assert.equal(recent.sent.length, 0);
});

test("SMTP failures retry with backoff and never drop the record; unknown outcomes are not resent", async () => {
  const temporary = engine({ rows: [due()], sendError: Object.assign(new Error("x"), { responseCode: 421, command: "RCPT TO" }) });
  await temporary.lib.processOutbox({ now: new Date(0) });
  assert.equal(temporary.rows[0].status, "scheduled");
  assert.ok(temporary.rows[0].nextAttemptAt.getTime() > 0);

  const permanent = engine({ rows: [due()], sendError: Object.assign(new Error("x"), { responseCode: 550, command: "RCPT TO" }) });
  await permanent.lib.processOutbox();
  assert.equal(permanent.rows[0].status, "failed");

  const unknown = engine({ rows: [due()], sendError: Object.assign(new Error("x"), { code: "ETIMEDOUT", command: "DATA" }) });
  await unknown.lib.processOutbox();
  assert.equal(unknown.rows[0].status, "uncertain");

  const crashed = engine({ rows: [due({ status: "processing", leaseUntil: new Date(0), sendStartedAt: new Date(0) })] });
  await crashed.lib.processOutbox();
  assert.equal(crashed.rows[0].status, "uncertain");
  assert.equal(crashed.sent.length, 0);
});

test("SMTP not configured postpones instead of failing and all automated mail respects the global SMTP switch", async () => {
  const off = engine({ rows: [due()], smtp: { host: "", enabled: false } });
  await off.lib.processOutbox({ now: new Date(0) });
  assert.equal(off.rows[0].status, "scheduled");

  const disabled = { host: "h", port: 1, username: "u", password: "p", enabled: false };
  const essential = engine({ rows: [due({ type: "money" })], smtp: disabled });
  await essential.lib.processOutbox();
  assert.equal(essential.rows[0].status, "scheduled");
  const optional = engine({ rows: [due()], smtp: disabled });
  await optional.lib.processOutbox({ now: new Date(0) });
  assert.equal(optional.rows[0].status, "scheduled");
});

test("layout escapes content, builds absolute CTA links and only shows unsubscribe when given", () => {
  const html = layout.renderNotificationEmail({
    subject: "S", heading: "<script>x</script>", paragraphs: ['a "b" <img src=x onerror=1>'], ctaLabel: "Abrir", ctaPath: "/organizador/eventos/1",
  }, origin);
  assert.ok(!html.html.includes("<script>x"));
  assert.ok(!html.html.includes("<img src=x"));
  assert.ok(html.html.includes(`${origin}/organizador/eventos/1`));
  assert.ok(html.text.includes(`Abrir: ${origin}/organizador/eventos/1`));
  assert.ok(layout.renderNotificationEmail({ subject: "s", heading: "h", paragraphs: [] }, origin, `${origin}/u`).html.includes("Deixar de receber"));
});

test("official logo is applied to template slots, injected when missing and falls back to text without a domain", () => {
  const logo = shared.brandLogoHtml(origin);
  assert.ok(logo.includes(`${origin}/api/public/brand-logo?variant=full`));
  assert.ok(logo.includes('alt="ConvitePlus"'));
  assert.ok(shared.brandLogoHtml(null).includes("Convite"));
  assert.ok(shared.previewWithBrandLogo("<p><!--conviteplus-logo--></p>", origin).includes("brand-logo"));
  const brand = loadSource("lib/email-brand.ts", { "@/lib/email-brand-shared": shared });
  process.env.PUBLIC_APP_URL = origin;
  return brand.applyBrandLogo("<html><body><p>Oi</p></body></html>").then(async (html) => {
    assert.ok(html.includes("<body><div") && html.includes("brand-logo"));
    assert.ok((await brand.applyBrandLogo("<p><!--conviteplus-logo--></p>")).includes("brand-logo"));
    delete process.env.PUBLIC_APP_URL;
  });
});

test("unsubscribe tokens are bound to the user and reject tampering", () => {
  const tokens = loadSource("lib/notifications/unsubscribe.ts");
  const token = tokens.createUnsubscribeToken(user);
  assert.equal(tokens.readUnsubscribeToken(token), user);
  assert.equal(tokens.readUnsubscribeToken(token.replace(user, "507f1f77bcf86cd799439011")), null);
  assert.equal(tokens.readUnsubscribeToken("lixo"), null);
});

test("every catalog notification renders with sample data and essential financial mail cannot be disabled", () => {
  const stub = new Proxy({}, { get: () => ({ exists: async () => null, find: () => ({ select: () => ({ lean: async () => [] }) }), findOne: () => ({ select: () => ({ lean: async () => null }) }) }) });
  const catalog = loadSource("lib/notifications/catalog.ts", {
    "@/lib/billing-display": loadSource("lib/billing-display.ts"),
    "@/lib/timezone": loadSource("lib/timezone.ts"),
    "@/models/CheckoutChargeDB": stub, "@/models/CheckoutOrderDB": stub, "@/models/EventDB": stub,
    "@/models/OrganizationMemberDB": stub, "@/models/UserDB": stub, "@/models/OrganizationDB":stub, "@/models/SubscriptionDB":stub,
  });
  const samples = loadSource("lib/notifications/samples.ts").SAMPLE_PAYLOAD;
  for (const [type, def] of Object.entries(catalog.NOTIFICATION_CATALOG)) {
    const email = layout.renderNotificationEmail(def.render(samples), origin);
    assert.ok(email.subject && email.html.includes("<!--conviteplus-logo-->"), type);
    assert.ok(!/undefined|NaN/.test(email.text), `${type} leaked an unformatted value`);
  }
  for (const type of ["payment_rejected", "payment_refunded", "payment_disputed", "subscription_cancelled", "subscription_expired"]) {
    assert.equal(catalog.NOTIFICATION_CATALOG[type].essential, true, type);
  }
  assert.equal(catalog.NOTIFICATION_CATALOG.checkout_abandoned.category, "commercial");
  assert.equal(catalog.NOTIFICATION_CATALOG.checkout_abandoned.defaultEnabled,false);
  assert.equal(catalog.NOTIFICATION_CATALOG.payment_approved,undefined,"receipt engine already owns approved payments");
  assert.equal(catalog.NOTIFICATION_CATALOG.publication_expiring,undefined,"prepaid rights do not expire");
});
