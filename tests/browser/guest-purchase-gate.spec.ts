import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const origin = "http://127.0.0.1:3100", eventId = "650000000000000000000001";
const ticketId = "650000000000000000009991", token = "CP1_" + "a".repeat(38) + "A";
const admission = { holderName: "Pessoa sintética da portaria", lotName: "Cortesia disponível", ticketNumber: 1, checkedInAt: "2027-06-12T19:00:00Z", checkedInBy: "Operador sintético" };

// Synthetic mutation responses exercise the real Next page and client states. Domain and
// authorization writes are tested separately against the disposable replica set.
test("free registration reviews first, ignores a rapid second confirmation and opens the wallet", async ({ page, context }) => {
  await context.addCookies([{ name: "conviteplus_guest_session", value: "E".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
  let writes = 0;
  await page.route("**/api/guest/events/" + eventId + "/ticket", async route => {
    if (route.request().method() !== "POST") return route.continue();
    writes++;
    expect(route.request().postDataJSON()).toEqual({ action: "issue", lotId: "650000000000000000000002" });
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ id: ticketId }) });
  });
  await page.goto("/ingressos/" + eventId);
  await page.getByRole("button", { name: "Adicionar Cortesia disponível" }).click();
  await page.getByRole("button", { name: "Conferir inscrição", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Confira sua inscrição" })).toBeVisible();
  expect(writes).toBe(0);
  await page.getByRole("button", { name: "Confirmar inscrição gratuita" }).evaluate(button => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await expect(page.getByRole("heading", { name: "Inscrição confirmada" })).toBeVisible();
  expect(writes).toBe(1);
  await expect(page.getByRole("link", { name: "Abrir meu ingresso" })).toHaveAttribute("href", "/convidado/ingressos");
  await expect(page.getByRole("button", { name: "Adicionar Cortesia disponível" })).toBeDisabled();
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(axe.violations.filter(row => ["critical", "serious"].includes(row.impact ?? "")).map(row => row.id)).toEqual([]);
});

test("uncertain registration keeps the original selection and sends the person to the existing wallet", async ({ page, context }) => {
  await context.addCookies([{ name: "conviteplus_guest_session", value: "E".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
  let writes = 0;
  await page.route("**/api/guest/events/" + eventId + "/ticket", async route => {
    if (route.request().method() !== "POST") return route.continue();
    writes++; await route.abort("failed");
  });
  await page.goto("/ingressos/" + eventId);
  await page.getByRole("button", { name: "Adicionar Cortesia disponível" }).click();
  await page.getByRole("button", { name: "Conferir inscrição", exact: true }).click();
  await page.getByRole("button", { name: "Confirmar inscrição gratuita" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "o pedido pode ter sido criado" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Consultar minha carteira" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirmar inscrição gratuita" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Inscrição confirmada" })).toHaveCount(0);
  expect(writes).toBe(1);
});

test("gate results identify an authorized admission and duplicate, clear prior identity on a denial and pause on uncertainty", async ({ page, context }) => {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
  let call = 0;
  await page.route("**/api/organizador/eventos/" + eventId + "/ticket-check-in", async route => {
    expect(route.request().postDataJSON()).toEqual({ token, source: "manual" });
    call++;
    const response = call === 1 ? { status: 200, body: { code: "CHECK_IN_APPROVED", id: ticketId, checkedInAt: admission.checkedInAt, admission } } : call === 2 ? { status: 409, body: { code: "TICKET_ALREADY_USED", admission } } : call === 3 ? { status: 400, body: { code: "INVALID_TICKET", admission } } : { status: 503, body: { code: "UNAVAILABLE" } };
    await route.fulfill({ status: response.status, contentType: "application/json", body: JSON.stringify(response.body) });
  });
  await page.goto("/organizador/eventos/" + eventId + "/portaria");
  await page.getByText("Digitar o código manualmente", { exact: true }).click();
  const gate = page.locator("[data-ticket-gate]");
  const input = gate.getByLabel("Código de entrada ConvitePlus"), submit = gate.getByRole("button", { name: "Validar entrada", exact: true });
  const result = gate.locator("[aria-live='assertive']");
  for (let attempt = 1; attempt <= 4; attempt++) {
    await input.fill(token);
    await expect(input).toHaveValue(token);
    await submit.click();
    if (attempt === 1) { await expect(page.getByText("Entrada autorizada", { exact: true })).toBeVisible(); await expect(page.getByText(admission.holderName, { exact: true })).toBeVisible(); }
    if (attempt === 2) { await expect(page.getByText("Este ingresso já foi utilizado", { exact: true })).toBeVisible(); await expect(page.getByText("Entrada anterior", { exact: true })).toBeVisible(); await expect(page.getByText(admission.checkedInBy, { exact: true })).toBeVisible(); }
    if (attempt === 3) { await expect(page.getByText("Ingresso inválido ou de outro evento", { exact: true })).toBeVisible(); await expect(page.getByText(admission.holderName, { exact: true })).toHaveCount(0); }
    if (attempt === 4) { await expect(page.getByText("Não foi possível confirmar a entrada", { exact: true })).toBeVisible(); await expect(input).toBeDisabled(); }
    // Each manual result moves focus on the next frame. Finish that interaction
    // before typing another code, including on WebKit's asynchronous text input.
    await expect(result).toBeFocused();
    await expect(input).toHaveValue("");
  }
  await page.getByRole("button", { name: "Conferi o histórico; continuar leituras" }).click();
  await expect(input).toBeEnabled();
  expect(call).toBe(4);
});
