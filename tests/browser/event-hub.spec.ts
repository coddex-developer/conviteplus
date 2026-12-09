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
  await expect(hub).toContainText("Evento RSVP do hub");
  await expect(nav.getByRole("link", { name: "Visão geral" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Convidados", exact: true })).toHaveAttribute("href", eventUrl(rsvp) + "/convidados");
  await expect(nav.getByRole("link", { name: "Vendas", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Imprimir lista", exact: true })).toHaveCount(0);
  await expect(nav.locator("ul")).toHaveCSS("flex-wrap", "nowrap");
  const scroller = nav.locator("[data-event-section-scroll]");
  if (info.project.name !== "desktop") {
    await expect.poll(() => scroller.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
    await scroller.evaluate(el => { el.scrollLeft = el.scrollWidth; });
    await expect.poll(() => scroller.evaluate(el => el.scrollLeft)).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => window.scrollX)).toBe(0);
  }
  for (const link of await nav.getByRole("link").all()) expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await nav.getByRole("link", { name: "Convidados", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${rsvp}/convidados$`));
  await expect(nav.getByRole("link", { name: "Convidados", exact: true })).toHaveAttribute("aria-current", "page");
  await expect.poll(() => scroller.evaluate(el => {
    const item = el.querySelector('[aria-current="page"]')?.getBoundingClientRect();
    const bounds = el.getBoundingClientRect();
    return !!item && item.left >= bounds.left - 1 && item.right <= bounds.right + 1;
  })).toBe(true);
  await expect(hub).toContainText("Evento RSVP do hub");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const accessibility = await new AxeBuilder({ page }).include("[data-event-section-nav]").include('[aria-label="Contexto do evento"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(accessibility.violations.map(v => v.id)).toEqual([]);
  // Ensure vertical scrolling never carries the section bar behind the main navbar.
  await hub.evaluate(el => { const spacer = document.createElement("div"); spacer.setAttribute("data-sticky-test-spacer", ""); spacer.style.height = "1500px"; el.append(spacer); });
  await page.evaluate(() => window.scrollTo(0, 500));
  await expect.poll(() => page.evaluate(() => {
    const topbar = document.querySelector("[data-shell-topbar]")!.getBoundingClientRect();
    const section = document.querySelector("[data-event-section-nav]")!.getBoundingClientRect();
    return Math.abs(topbar.bottom - section.top);
  })).toBeLessThanOrEqual(2);
  await page.evaluate(() => { document.querySelector("[data-sticky-test-spacer]")?.remove(); window.scrollTo(0, 0); });
  await nav.getByRole("link", { name: "Visão geral" }).focus();
  await page.keyboard.press("Tab");
  await expect(nav.getByRole("link", { name: "Relatório", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`${rsvp}/relatorio$`));
  await page.screenshot({ path: info.outputPath("event-hub-rsvp.png"), fullPage: true });
  await context.addCookies([{ name: "cp_app_theme", value: "dark", url: "http://127.0.0.1:3100", sameSite: "Lax" }]);
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.reload();
  const darkAccessibility = await new AxeBuilder({ page }).include("[data-event-section-nav]").include('[aria-label="Contexto do evento"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(darkAccessibility.violations.map(v => v.id)).toEqual([]);
  await page.screenshot({ path: info.outputPath("event-hub-rsvp-dark.png"), fullPage: true });
  await page.goto(eventUrl(rsvp) + "/editar");
  await expect(page.locator("[data-event-hub]")).toHaveCount(0);
  await page.goto(eventUrl(rsvp));
  await expect(nav.getByRole("link", { name: "Visualizar convite", exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Prévia no estúdio", exact: true })).toHaveAttribute("href", eventUrl(rsvp) + "/editar");
});

test("ticket owner, gate manager, archived event and foreign organization keep separate capabilities", async ({ page, context }) => {
  const destinations = () => page.getByRole("navigation", { name: "Seções do evento" }).getByRole("link");
  await signIn(context, "A");
  await page.goto(eventUrl(ticket) + "/ingressos");
  let choices = await destinations();
  await expect(choices.filter({ hasText: /^Vendas$/ })).toBeVisible();
  await expect(choices.filter({ hasText: /^Participantes$/ })).toBeVisible();
  await expect(choices.filter({ hasText: /^Convidados$/ })).toHaveCount(0);
  await page.goto(eventUrl(archived));
  await expect(page.locator("[data-event-hub]")).toContainText("Arquivado");
  choices = await destinations();
  await expect(choices).toHaveCount(2);
  await expect(choices.filter({ hasText: /^Relatório$/ })).toBeVisible();
  await signIn(context, "G");
  await page.goto(eventUrl(ticket) + "/portaria");
  choices = await destinations();
  await expect(choices.filter({ hasText: /^Portaria$/ })).toBeVisible();
  await expect(choices.filter({ hasText: /^Vendas$/ })).toHaveCount(0);
  await expect(choices.filter({ hasText: /^Participantes$/ })).toHaveCount(0);
  await expect(choices.filter({ hasText: /^Relatório$/ })).toHaveCount(0);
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
