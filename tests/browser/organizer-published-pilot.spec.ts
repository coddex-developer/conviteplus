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
  const attendance = page.getByRole("region", { name: "Confirmações", exact: true });
  await expect(attendance.getByText("Total de pessoas confirmadas").locator("..")).toContainText("3");
  await expect(attendance.getByText("Acompanhantes", { exact: true }).locator("..")).toContainText("2");
  await expect(attendance.getByText("Confirmados", { exact: true }).locator("..")).toContainText("1");
  await expect(page.getByRole("link", { name: "Visualizar convite", exact: true })).toHaveAttribute("target", "_blank");
  await expect(page.getByRole("link", { name: "Visualizar convite", exact: true })).toHaveAttribute("rel", "noopener noreferrer");
  const publicHref = await page.getByRole("link", { name: "Visualizar convite", exact: true }).getAttribute("href");
  const publicUrl = new URL(publicHref!, "http://127.0.0.1:3100");
  expect(publicUrl.pathname).toBe(`/convite/${eventId}`);
  expect(publicUrl.searchParams.get("token")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  await expect(page.getByRole("link", { name: "Editar evento", exact: true })).toHaveAttribute("href", base + "/editar");
  await page.getByRole("button", { name: "Mais opções", exact: true }).click();
  await page.getByRole("button", { name: "Copiar link do convite", exact: true }).click();
  await expect.poll(() => copied.length).toBe(1);
  expect(new URL(copied[0]).pathname).toBe(`/convite/${eventId}`);
  expect(new URL(copied[0]).searchParams.get("token")).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(publicUrl.searchParams.get("token")).toBe(new URL(copied[0]).searchParams.get("token"));
  await expect(page.getByText("Publicação e regras de presença", { exact: true })).toBeVisible();
  await expect(page.getByText("Alteração de resposta ativa", { exact: true })).toBeVisible();
  await expect(page.getByText("Até 2 acompanhante(s)", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Notificações por e-mail/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  const audit = await new AxeBuilder({ page }).include("[data-event-hero]").include("[data-event-section-nav]").include("[data-event-metrics]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(audit.violations.map(v => v.id)).toEqual([]);
  await page.screenshot({ path: info.outputPath("organizer-pilot-published.png"), fullPage: true });
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "B".repeat(43), url: "http://127.0.0.1:3100", httpOnly: true, sameSite: "Lax" }]);
  const denied = await page.request.get(`/api/organizador/eventos/${eventId}`);
  expect(denied.status()).toBe(404);
  await page.goto(base);
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto" })).toHaveCount(0);
});
