import { test, expect, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const rsvp = "660000000000000000000001";
const archived = "660000000000000000000002";
const ticket = "650000000000000000000001";
const eventUrl = (id: string) => `/organizador/eventos/${id}`;
async function signIn(context: BrowserContext, token: string) {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: token.repeat(43), url: "http://127.0.0.1:3100", httpOnly: true, sameSite: "Lax" }]);
}

test("RSVP hub preserves event context, original URLs and accessible navigation", async ({ page, context }, info) => {
  await signIn(context, "A");
  await page.setViewportSize({ width: info.project.name === "desktop" ? 1440 : 320, height: 900 });
  await page.goto(eventUrl(rsvp));
  const hub = page.locator("[data-event-hub]");
  const nav = hub.locator('nav[aria-label="Seções do evento"]');
  const mobile = info.project.name !== "desktop";
  const selector = hub.getByRole("combobox", { name: "Seção do evento" });
  await expect(hub).toContainText("Evento RSVP do hub");
  if (mobile) {
    await expect(selector).toBeVisible();
    await expect(selector).toContainText("Visão geral");
    expect((await selector.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await selector.click();
    await expect(page.getByRole("option", { name: "Vendas", exact: true })).toHaveCount(0);
    await expect(page.getByRole("option", { name: "Imprimir lista", exact: true })).toHaveCount(0);
    await page.getByRole("option", { name: "Convidados", exact: true }).click();
  } else {
    await expect(nav.getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
    await expect(nav.getByRole("link", { name: "Convidados", exact: true })).toHaveAttribute("href", eventUrl(rsvp) + "/convidados");
    await expect(nav.getByRole("link", { name: "Vendas", exact: true })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Imprimir lista" })).toHaveCount(0);
    await expect(nav.locator("ul")).toHaveCSS("display", "flex");
    for (const link of await nav.getByRole("link").all()) expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await nav.getByRole("link", { name: "Convidados", exact: true }).click();
  }
  await expect(page).toHaveURL(new RegExp(`${rsvp}/convidados$`));
  if (mobile) await expect(selector).toContainText("Convidados");
  else await expect(nav.getByRole("link", { name: "Convidados", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(hub).toContainText("Evento RSVP do hub");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const accessibility = await new AxeBuilder({ page }).include("[data-event-hub]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(accessibility.violations.map(v => v.id)).toEqual([]);
  if (mobile) {
    await selector.focus();
    await page.keyboard.press("Space");
    await expect(selector).toHaveAttribute("aria-expanded", "true");
    // Base UI opens the popup before its animation-frame focus handoff. Verify
    // the active option before sending each key so WebKit cannot target the trigger.
    await expect(page.getByRole("option", { name: "Convidados", exact: true })).toBeFocused();
    await page.keyboard.press("Home");
    await expect(page.getByRole("option", { name: "Visão geral", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("option", { name: "Relatório", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`${rsvp}/relatorio$`));
    await expect(selector).toContainText("Relatório");
  } else {
    await nav.getByRole("link", { name: "Visão geral" }).focus();
    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: "Relatório", exact: true })).toBeFocused();
  }
  await page.screenshot({ path: info.outputPath("event-hub-rsvp.png"), fullPage: true });
  await context.addCookies([{ name: "cp_app_theme", value: "dark", url: "http://127.0.0.1:3100", sameSite: "Lax" }]);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.reload();
  const darkAccessibility = await new AxeBuilder({ page }).include("[data-event-hub]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(darkAccessibility.violations.map(v => v.id)).toEqual([]);
  await page.screenshot({ path: info.outputPath("event-hub-rsvp-dark.png"), fullPage: true });
  await page.goto(eventUrl(rsvp) + "/editar");
  await expect(page.locator("[data-event-hub]")).toHaveCount(0);
  await page.goto(eventUrl(rsvp));
  if (mobile) {
    await selector.click();
    await expect(page.getByRole("option", { name: "Visualizar convite", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");
  } else await expect(nav.getByRole("link", { name: "Visualizar convite", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Prévia no estúdio", exact: true })).toHaveAttribute("href", eventUrl(rsvp) + "/editar");
});

test("ticket owner, gate manager, archived event and foreign organization keep separate capabilities", async ({ page, context }, info) => {
  const mobile = info.project.name !== "desktop";
  async function destinations() {
    const hub = page.locator("[data-event-hub]");
    if (mobile) {
      await hub.getByRole("combobox", { name: "Seção do evento" }).click();
      return page.getByRole("option");
    }
    return hub.getByRole("navigation", { name: "Seções do evento" }).getByRole("link");
  }
  await signIn(context, "A");
  await page.goto(eventUrl(ticket) + "/ingressos");
  let choices = await destinations();
  await expect(choices.filter({ hasText: /^Vendas$/ })).toBeVisible();
  await expect(choices.filter({ hasText: /^Participantes$/ })).toBeVisible();
  await expect(choices.filter({ hasText: /^Convidados$/ })).toHaveCount(0);
  if (mobile) await page.keyboard.press("Escape");
  await page.goto(eventUrl(archived));
  await expect(page.locator("[data-event-hub]")).toContainText("Arquivado");
  choices = await destinations();
  await expect(choices).toHaveCount(2);
  await expect(choices.filter({ hasText: /^Relatório$/ })).toBeVisible();
  if (mobile) await page.keyboard.press("Escape");
  await signIn(context, "G");
  await page.goto(eventUrl(ticket) + "/portaria");
  choices = await destinations();
  await expect(choices.filter({ hasText: /^Portaria$/ })).toBeVisible();
  await expect(choices.filter({ hasText: /^Vendas$/ })).toHaveCount(0);
  await expect(choices.filter({ hasText: /^Participantes$/ })).toHaveCount(0);
  await expect(choices.filter({ hasText: /^Relatório$/ })).toHaveCount(0);
  if (mobile) await page.keyboard.press("Escape");
  await signIn(context, "B");
  await page.goto(eventUrl(rsvp));
  await expect(page.locator("[data-event-hub]")).toHaveCount(0);
  await expect(page.getByText("Evento RSVP do hub", { exact: true })).toHaveCount(0);
  const response = await page.request.get(`/api/organizador/eventos/${rsvp}`);
  expect(response.status()).toBe(404);
});

test("anonymous event navigation requires an organizer session", async ({ page }) => {
  await page.goto(eventUrl(rsvp));
  await expect(page).toHaveURL(/\/entrar(?:\?|$)/);
  await expect(page.locator("[data-event-hub]")).toHaveCount(0);
});
