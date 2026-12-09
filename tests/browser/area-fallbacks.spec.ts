import { test, expect, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const origin = "http://127.0.0.1:3100";
const missingId = "650000000000000000009999";
const foreignEvent = "660000000000000000000001";

async function signIn(context: BrowserContext, role: "admin" | "organizer", token: string) {
  await context.addCookies([{ name: `conviteplus_${role}_session`, value: token.repeat(43), url: origin, httpOnly: true, sameSite: role === "admin" ? "Strict" : "Lax" }]);
}

test("organizer absent and foreign resources share a generic scoped fallback", async ({ page, context }) => {
  await signIn(context, "organizer", "B");
  for (const id of [missingId, foreignEvent]) {
    await page.goto(`/organizador/eventos/${id}`);
    const heading = page.getByRole("heading", { name: "Página não encontrada", exact: true });
    await expect(heading).toBeVisible();
    const fallback = heading.locator("..");
    await expect(fallback.getByRole("link", { name: "Voltar à área do organizador", exact: true })).toHaveAttribute("href", "/organizador");
    await expect(page.getByText("Evento RSVP do hub", { exact: true })).toHaveCount(0);
    await expect(page.locator("[data-event-hub]")).toHaveCount(0);
    await expect(fallback).not.toContainText(id);
    const audit = await new AxeBuilder({ page }).include("section:has(h1)").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
    expect(audit.violations.map(violation => violation.id)).toEqual([]);
  }
  await page.getByRole("link", { name: "Voltar à área do organizador", exact: true }).click();
  await expect(page).toHaveURL(origin + "/organizador");
  await expect(page.locator('[data-app-shell="organizer"]')).toBeVisible();
});

test("admin missing account keeps a generic fallback and working area return", async ({ page, context }) => {
  await signIn(context, "admin", "D");
  await page.goto(`/admin/convidados/${missingId}`);
  const heading = page.getByRole("heading", { name: "Página não encontrada", exact: true });
  await expect(heading).toBeVisible();
  const fallback = heading.locator("..");
  await expect(fallback).not.toContainText(missingId);
  const back = fallback.getByRole("link", { name: "Voltar à área administrativa", exact: true });
  await expect(back).toHaveAttribute("href", "/admin");
  await back.click();
  await expect(page).toHaveURL(origin + "/admin");
  await expect(page.locator('[data-app-shell="admin"]')).toBeVisible();
});

test("missing authenticated resources still require their real session", async ({ page }) => {
  await page.goto(`/organizador/eventos/${missingId}`);
  await expect(page).toHaveURL(/\/entrar(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Página não encontrada", exact: true })).toHaveCount(0);
  await page.goto(`/admin/convidados/${missingId}`);
  await expect(page).toHaveURL(/\/admin\/entrar(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Página não encontrada", exact: true })).toHaveCount(0);
});
