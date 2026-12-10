import { createHash, createHmac, randomBytes } from "node:crypto";
import { MongoClient, ObjectId } from "mongodb";
import { expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { test } from "../helpers/https-browser-fixture";

const endpoint = "/api/organizador/conta";
function database() {
  const value = process.env.MONGODB_URI;
  if (!value || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || process.env.JWT_SECRET !== "ci-only-not-a-real-secret-0123456789" || process.env.SETTINGS_ENCRYPTION_KEY !== "ci-only-not-a-real-key-012345678901") throw Error("Isolated MFA browser fixtures required");
  const url = new URL(value);
  if (url.protocol !== "mongodb:" || url.hostname !== "127.0.0.1" || url.port !== "27017" || url.pathname !== "/conviteplus_ci_browser" || url.username || url.password) throw Error("Refusing non-local database");
  return new MongoClient(value);
}
function currentCode(secret: string, offset = 0) {
  let value = 0, bits = 0; const bytes: number[] = [];
  for (const letter of secret) {
    const digit = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter);
    if (digit < 0) throw Error("Invalid synthetic authenticator key");
    value = (value << 5) | digit; bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 255); }
  }
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest(), position = digest[19] & 15;
  return ((digest.readUInt32BE(position) & 0x7fffffff) % 1000000).toString().padStart(6, "0");
}

test("organizer enrolls, confirms a financial action once and replaces the authenticator through real recovery", async ({ page, context, httpsOrigin: origin }) => {
  test.setTimeout(90000);
  const mongo = database();
  const userId = new ObjectId(), organizationId = new ObjectId(), token = randomBytes(32).toString("base64url"), now = new Date();
  const db = (await mongo.connect()).db();
  try {
    await db.collection("organizationdbs").insertOne({ _id: organizationId, name: "CI financial verification", active: true });
    await db.collection("userdbs").insertOne({ _id: userId, name: "CI financial owner", login: `ci-mfa-${userId}@example.invalid`, role: "organizer", active: true, emailVerifiedAt: now });
    await db.collection("organizationmemberdbs").insertOne({ userId, organizationId, role: "owner", active: true });
    await db.collection("sessiondbs").insertOne({ role: "organizer", subjectId: userId, organizationId, tokenHash: createHash("sha256").update(token).digest("hex"), createdAt: now, authenticatedAt: now, expiresAt: new Date(now.getTime() + 3600000) });
    await context.addCookies([{ name: "conviteplus_organizer_session", value: token, url: origin, httpOnly: true, secure: true, sameSite: "Lax" }]);
    await page.goto("/organizador/conta/seguranca");
    const panel = page.getByRole("heading", { name: "Verificação em duas etapas", exact: true }).locator("..");
    await panel.getByRole("button", { name: "Configurar aplicativo de autenticação", exact: true }).click();
    const key = panel.getByRole("textbox", { name: "Chave de configuração" });
    const secret = await key.inputValue();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    const recoveryCodes = await panel.getByRole("list", { name: "Códigos de recuperação" }).getByRole("listitem").allTextContents();
    expect(recoveryCodes).toHaveLength(10); expect(new Set(recoveryCodes).size).toBe(10);
    const download = page.waitForEvent("download");
    await panel.getByRole("button", { name: "Salvar códigos de recuperação" }).click();
    expect((await download).suggestedFilename()).toBe("conviteplus-codigos-de-recuperacao.txt");
    await panel.getByRole("textbox", { name: "Código de 6 dígitos" }).fill(currentCode(secret));
    const confirm = panel.getByRole("button", { name: "Confirmar proteção", exact: true });
    await expect(confirm).toBeDisabled();
    await panel.getByRole("checkbox", { name: "Guardei os códigos em um local privado." }).check();
    const verified = page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.action === "mfa_verify");
    await confirm.click(); expect((await verified).status()).toBe(200);
    await expect(panel.getByRole("status")).toHaveText("Proteção ativa. Sua identidade foi confirmada.");
    await expect(key).toHaveCount(0);
    await expect(panel.getByRole("list", { name: "Códigos de recuperação" })).toHaveCount(0);
    const cookies = (await context.cookies(origin)).filter(cookie => cookie.name === "conviteplus_organizer_session");
    expect(cookies).toHaveLength(1);
    expect(cookies[0]).toMatchObject({ httpOnly: true, secure: true, domain: "localhost", path: "/" });
    expect(cookies[0].value).not.toBe(token);
    const status = await page.request.post(origin + endpoint, { headers: { Origin: origin }, data: { action: "mfa_status" } });
    expect(status.status()).toBe(200); expect(await status.json()).toMatchObject({ enrolled: true, recentlyVerified: true });
    const accessibility = await new AxeBuilder({ page }).include("[data-financial-security]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(accessibility.violations.map(violation => violation.id)).toEqual([]);

    // A manual synthetic subscription has no provider ID and no approved charge;
    // its cancellation stays inside this disposable database and sends no email.
    await db.collection("subscriptiondbs").insertOne({ organizationId, planId: new ObjectId(), planName: "CI manual coverage", priceCents: 1000, maxActiveEvents: 2, peoplePerEvent: 20, startedAt: now, expiresAt: new Date(now.getTime() + 30 * 86400000), status: "active", providerSubscriptionId: null, revokedAt: null });
    await db.collection("sessiondbs").updateMany({ subjectId: userId }, { $unset: { financialMfaVersion: "", financialMfaVerifiedAt: "" } });
    const intents: unknown[] = [];
    page.on("request", request => { if (request.url().endsWith("/api/organizador/assinatura") && request.method() === "PATCH") intents.push(request.postDataJSON()); });
    await page.goto("/organizador/conta");
    await page.getByRole("button", { name: "Cancelar mensalidade", exact: true }).click();
    await page.getByRole("button", { name: "Manter assinatura", exact: true }).click();
    expect(intents).toHaveLength(0);
    await page.goto("/organizador/assinatura");
    await page.getByRole("button", { name: "Cancelar mensalidade", exact: true }).click();
    const management = page.getByRole("dialog", { name: "Cancelar renovação automática", exact: true });
    const reason = management.getByRole("textbox", { name: "Motivo do cancelamento" });
    await reason.fill("Cancelamento sintético com confirmação");
    const cancel = management.getByRole("button", { name: "Confirmar cancelamento", exact: true });
    await cancel.click();
    const challenge = page.getByRole("dialog", { name: "Confirme que é você", exact: true });
    await expect(challenge).toBeVisible();
    await challenge.getByRole("button", { name: "Voltar sem continuar" }).click();
    await expect(challenge).not.toBeVisible();
    await expect(cancel).toBeEnabled(); await expect(cancel).toBeFocused();
    await expect(reason).toHaveValue("Cancelamento sintético com confirmação");
    expect(intents).toHaveLength(1);
    expect((await db.collection("subscriptiondbs").findOne({ organizationId }))?.status).toBe("active");
    await cancel.click();
    // The next accepted 30-second window avoids replaying the enrollment code.
    await challenge.getByRole("textbox", { name: "Código de 6 dígitos" }).fill(currentCode(secret, 1));
    const changed = page.waitForResponse(response => response.url().endsWith("/api/organizador/assinatura") && response.request().method() === "PATCH" && response.status() !== 403);
    await challenge.getByRole("button", { name: "Confirmar e continuar", exact: true }).click();
    expect((await changed).status()).toBe(200);
    expect(intents).toHaveLength(3); expect(intents[2]).toEqual(intents[1]);
    await expect(page.getByText("Renovação automática cancelada", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancelar mensalidade", exact: true })).toHaveCount(0);
    await page.goto("/organizador/conta");
    await expect(page.getByText("Cancelamento programado", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancelar mensalidade", exact: true })).toHaveCount(0);
    expect(await db.collection("billingledgerdbs").countDocuments({ organizationId, kind: "subscription_cancelled" })).toBe(1);
    await page.goto("/organizador/conta/seguranca");
    await expect(panel.getByRole("status")).toHaveText("Proteção ativa. Sua identidade foi confirmada.");

    await panel.getByRole("button", { name: "Não tenho acesso ao aplicativo" }).click();
    await panel.getByRole("textbox", { name: "Código de recuperação", exact: true }).fill(recoveryCodes[0]);
    const recovering = page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.action === "mfa_recover");
    await panel.getByRole("button", { name: "Configurar novo aplicativo", exact: true }).click();
    expect((await recovering).status()).toBe(200);
    const replacement = await key.inputValue(); expect(replacement).not.toBe(secret);
    const pending = await page.request.post(origin + endpoint, { headers: { Origin: origin }, data: { action: "mfa_status" } });
    expect(await pending.json()).toMatchObject({ enrolled: false, recentlyVerified: false });
    await panel.getByRole("textbox", { name: "Código de 6 dígitos" }).fill(currentCode(replacement));
    await expect(confirm).toBeDisabled();
    await panel.getByRole("checkbox", { name: "Guardei os códigos em um local privado." }).check();
    const recovered = page.waitForResponse(response => response.url().endsWith(endpoint) && response.request().postDataJSON()?.action === "mfa_verify");
    await confirm.click(); expect((await recovered).status()).toBe(200);
    await expect(panel.getByRole("status")).toHaveText("Proteção ativa. Sua identidade foi confirmada.");
    const replay = await page.request.post(origin + endpoint, { headers: { Origin: origin }, data: { action: "mfa_recover", code: recoveryCodes[0] } });
    expect(replay.status()).toBe(400); expect((await replay.json()).code).toBe("MFA_INVALID");
    expect(await page.evaluate(secrets => [localStorage, sessionStorage].flatMap(storage => Object.values(storage)).some(value => secrets.some(secret => value.includes(secret))), [secret, replacement, ...recoveryCodes])).toBe(false);
  } finally {
    for (const collection of ["organizermfadbs", "organizermfachallengedbs", "sessiondbs"]) await db.collection(collection).deleteMany({ subjectId: userId });
    await db.collection("auditlogdbs").deleteMany({ actorId: userId });
    await db.collection("billingledgerdbs").deleteMany({ organizationId });
    await db.collection("subscriptiondbs").deleteMany({ organizationId });
    await db.collection("organizationmemberdbs").deleteMany({ userId, organizationId });
    await db.collection("userdbs").deleteOne({ _id: userId });
    await db.collection("organizationdbs").deleteOne({ _id: organizationId });
    await mongo.close();
  }
});
