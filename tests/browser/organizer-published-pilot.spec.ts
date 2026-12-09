import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const eventId = "670000000000000000000001";
const base = `/organizador/eventos/${eventId}`;

test("published organizer pilot reads real scoped attendance and preserves actions", async ({ page, context }, info) => {
  const copied: string[] = [];
  await page.exposeFunction("capturePilotClipboard", (value: string) => copied.push(value));
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: {
    writeText: (value: string) => (window as unknown as { capturePilotClipboard: (value: string) => Promise<void> }).capturePilotClipboard(value),
  } }));
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: "http://127.0.0.1:3100", httpOnly: true, sameSite: "Lax" }]);
  await page.setViewportSize({ width: info.project.name === "desktop" ? 1440 : 320, height: 900 });
  await page.goto(base);
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Compartilhe seu convite" })).toBeVisible();
  const attendance = page.getByRole("region", { name: "Confirmações", exact: true });
  await expect(attendance).toContainText("3 pessoas confirmadas");
  await expect(attendance.getByText("Acompanhantes confirmados").locator("..")).toContainText("2");
  await expect(attendance.getByText("Respostas afirmativas").locator("..")).toContainText("1");
  const viewInvite = page.getByRole("link", { name: "Ver convite", exact: true });
  const invitationHref = await viewInvite.getAttribute("href");
  expect(invitationHref).toMatch(new RegExp(`^/convite/${eventId}\\?token=[A-Za-z0-9_-]{43}import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const eventId = "670000000000000000000001";
const base = `/organizador/eventos/${eventId}`;

test("published organizer pilot reads real scoped attendance and preserves actions", async ({ page, context }, info) => {
  const copied: string[] = [];
  await page.exposeFunction("capturePilotClipboard", (value: string) => copied.push(value));
  await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { value: {
    writeText: (value: string) => (window as unknown as { capturePilotClipboard: (value: string) => Promise<void> }).capturePilotClipboard(value),
  } }));
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: "http://127.0.0.1:3100", httpOnly: true, sameSite: "Lax" }]);
  await page.setViewportSize({ width: info.project.name === "desktop" ? 1440 : 320, height: 900 });
  await page.goto(base);
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Compartilhe seu convite" })).toBeVisible();
  const attendance = page.getByRole("region", { name: "Confirmações", exact: true });
  await expect(attendance).toContainText("3 pessoas confirmadas");
  await expect(attendance.getByText("Acompanhantes confirmados").locator("..")).toContainText("2");
  await expect(attendance.getByText("Respostas afirmativas").locator("..")).toContainText("1");
));
  await expect(page.getByRole("link", { name: "Editar convite", exact: true })).toHaveAttribute("href", base + "/editar");
  await page.getByRole("button", { name: "Copiar link", exact: true }).click();
  await expect.poll(() => copied.length).toBe(1);
  expect(new URL(copied[0]).pathname).toBe(`/convite/${eventId}`);
  expect(new URL(copied[0]).searchParams.get("token")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(new URL(copied[0]).pathname + new URL(copied[0]).search).toBe(invitationHref);
  const invitationPage = await context.newPage();
  await invitationPage.goto(invitationHref!);
  await expect(invitationPage.getByText("Convite publicado do piloto", { exact: true }).first()).toBeVisible();
  await expect(invitationPage.locator("[data-event-hub]")).toHaveCount(0);
  await invitationPage.close();
  await page.getByText("Publicação e regras de presença", { exact: true }).click();
  await expect(page.getByText("Alteração de resposta ativa", { exact: true })).toBeVisible();
  await expect(page.getByText("Até 2 acompanhante(s)", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ajustes do evento", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Comunicação", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const audit = await new AxeBuilder({ page }).include("[aria-labelledby='share-heading']").include("[aria-labelledby='attendance-heading']").include("[aria-labelledby='manage-heading']").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(audit.violations.map(v => v.id)).toEqual([]);
  await page.screenshot({ path: info.outputPath("organizer-pilot-published.png"), fullPage: true });
  const hub = page.locator("[data-event-hub]");
  if (info.project.name === "desktop") {
    const link = hub.getByRole("link", { name: "Visualizar convite", exact: true });
    await expect(link).toHaveAttribute("href", invitationHref!);
    await link.click();
  } else {
    await hub.getByRole("combobox", { name: "Seção do evento" }).click();
    await page.getByRole("option", { name: "Visualizar convite", exact: true }).click();
  }
  await expect(page).toHaveURL(url => url.pathname + url.search === invitationHref);
  await expect(page.locator("[data-event-hub]")).toHaveCount(0);
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "B".repeat(43), url: "http://127.0.0.1:3100", httpOnly: true, sameSite: "Lax" }]);
  const denied = await page.request.get(`/api/organizador/eventos/${eventId}`);
  expect(denied.status()).toBe(404);
  await page.goto(base);
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto" })).toHaveCount(0);
});
