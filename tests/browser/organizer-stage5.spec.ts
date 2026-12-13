import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:3100", rsvp = "670000000000000000000001", ticket = "650000000000000000000001";
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
});

test("organizer search covers the stored list and returns with its URL filters", async ({ page }, info) => {
  await page.goto("/organizador/eventos");
  await page.getByRole("search", { name: "Buscar eventos" }).getByRole("searchbox").fill("Convite publicado do piloto");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("status").filter({ hasText: /eventos? encontrados?/ })).toContainText("1 evento encontrado");
  const card = page.getByRole("link").filter({ has: page.getByRole("heading", { name: "Convite publicado do piloto", exact: true }) });
  await card.click();
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar à lista filtrada", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("searchbox")).toHaveValue("Convite publicado do piloto");
  await page.screenshot({ path: info.outputPath("organizer-filter-return.png"), fullPage: true });
});

test("organizer overview consolidates reporting and exports authorized filtered CSV", async ({ page }, info) => {
  await page.goto(`/organizador/eventos/${rsvp}/relatorio`);
  await expect(page).toHaveURL(new RegExp(`/organizador/eventos/${rsvp}import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:3100", rsvp = "670000000000000000000001", ticket = "650000000000000000000001";
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
});

test("organizer search covers the stored list and returns with its URL filters", async ({ page }, info) => {
  await page.goto("/organizador/eventos");
  await page.getByRole("search", { name: "Buscar eventos" }).getByRole("searchbox").fill("Convite publicado do piloto");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("status").filter({ hasText: /eventos? encontrados?/ })).toContainText("1 evento encontrado");
  const card = page.getByRole("link").filter({ has: page.getByRole("heading", { name: "Convite publicado do piloto", exact: true }) });
  await card.click();
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar à lista filtrada", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("searchbox")).toHaveValue("Convite publicado do piloto");
  await page.screenshot({ path: info.outputPath("organizer-filter-return.png"), fullPage: true });
});

test("organizer overview consolidates reporting and exports authorized filtered CSV", async ({ page }, info) => {
  await page.goto(`/organizador/eventos/${rsvp}/relatorio`);
));
  await expect(page.getByRole("heading", { name: "Ações do evento", exact: true })).toBeVisible();
  await expect(page.getByText("não o comparecimento físico", { exact: false })).toBeVisible();
  await expect(page.getByText("Total de pessoas confirmadas", { exact: true }).locator("..")).toContainText("3");
  await expect(page.getByRole("navigation", { name: "Seções do evento" }).getByRole("link", { name: "Relatório", exact: true })).toHaveCount(0);
  await page.goto(`/organizador/eventos/${rsvp}/convidados?estado=confirmed`);
  await expect(page).toHaveURL(/convidados\?estado=confirmed/);
  await expect(page.getByText("Pessoa confirmada CI", { exact: true })).toBeVisible();
  await expect(page.getByText("Pessoa pendente CI", { exact: true })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar participantes CSV", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`participantes-${rsvp}.csv`);
  const stream = await file.createReadStream(); expect(stream).toBeTruthy();
  let csv = ""; for await (const chunk of stream!) csv += chunk.toString();
  expect(csv).toContain('"Pessoa confirmada CI"'); expect(csv).not.toContain("Pessoa pendente CI"); expect(csv).not.toMatch(/tokenHash|tokenExpiresAt|googleSub/);
  await page.goto(`/organizador/eventos/${ticket}/relatorio`);
  await expect(page).toHaveURL(new RegExp(`/organizador/eventos/${ticket}import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:3100", rsvp = "670000000000000000000001", ticket = "650000000000000000000001";
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
});

test("organizer search covers the stored list and returns with its URL filters", async ({ page }, info) => {
  await page.goto("/organizador/eventos");
  await page.getByRole("search", { name: "Buscar eventos" }).getByRole("searchbox").fill("Convite publicado do piloto");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("status").filter({ hasText: /eventos? encontrados?/ })).toContainText("1 evento encontrado");
  const card = page.getByRole("link").filter({ has: page.getByRole("heading", { name: "Convite publicado do piloto", exact: true }) });
  await card.click();
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar à lista filtrada", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("searchbox")).toHaveValue("Convite publicado do piloto");
  await page.screenshot({ path: info.outputPath("organizer-filter-return.png"), fullPage: true });
});

test("organizer overview consolidates reporting and exports authorized filtered CSV", async ({ page }, info) => {
  await page.goto(`/organizador/eventos/${rsvp}/relatorio`);
  await expect(page).toHaveURL(new RegExp(`/organizador/eventos/${rsvp}import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { writeFile } from "node:fs/promises";

const origin = "http://127.0.0.1:3100", rsvp = "670000000000000000000001", ticket = "650000000000000000000001";
test.beforeEach(async ({ context }) => {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: origin, httpOnly: true, sameSite: "Lax" }]);
});

test("organizer search covers the stored list and returns with its URL filters", async ({ page }, info) => {
  await page.goto("/organizador/eventos");
  await page.getByRole("search", { name: "Buscar eventos" }).getByRole("searchbox").fill("Convite publicado do piloto");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("status").filter({ hasText: /eventos? encontrados?/ })).toContainText("1 evento encontrado");
  const card = page.getByRole("link").filter({ has: page.getByRole("heading", { name: "Convite publicado do piloto", exact: true }) });
  await card.click();
  await expect(page.getByRole("heading", { name: "Convite publicado do piloto", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Voltar à lista filtrada", exact: true }).click();
  await expect(page).toHaveURL(/q=Convite\+publicado\+do\+piloto/);
  await expect(page.getByRole("searchbox")).toHaveValue("Convite publicado do piloto");
  await page.screenshot({ path: info.outputPath("organizer-filter-return.png"), fullPage: true });
});

test("organizer overview consolidates reporting and exports authorized filtered CSV", async ({ page }, info) => {
  await page.goto(`/organizador/eventos/${rsvp}/relatorio`);
));
  await expect(page.getByRole("heading", { name: "Ações do evento", exact: true })).toBeVisible();
  await expect(page.getByText("não o comparecimento físico", { exact: false })).toBeVisible();
  await expect(page.getByText("Total de pessoas confirmadas", { exact: true }).locator("..")).toContainText("3");
  await expect(page.getByRole("navigation", { name: "Seções do evento" }).getByRole("link", { name: "Relatório", exact: true })).toHaveCount(0);
  await page.goto(`/organizador/eventos/${rsvp}/convidados?estado=confirmed`);
  await expect(page).toHaveURL(/convidados\?estado=confirmed/);
  await expect(page.getByText("Pessoa confirmada CI", { exact: true })).toBeVisible();
  await expect(page.getByText("Pessoa pendente CI", { exact: true })).toHaveCount(0);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exportar participantes CSV", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe(`participantes-${rsvp}.csv`);
  const stream = await file.createReadStream(); expect(stream).toBeTruthy();
  let csv = ""; for await (const chunk of stream!) csv += chunk.toString();
  expect(csv).toContain('"Pessoa confirmada CI"'); expect(csv).not.toContain("Pessoa pendente CI"); expect(csv).not.toMatch(/tokenHash|tokenExpiresAt|googleSub/);
  await page.goto(`/organizador/eventos/${ticket}/relatorio`);
  ));
  await expect(page.getByText("Entradas validadas", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Duplicar evento", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: "Preparar uma nova edição", exact: true })).toBeVisible();
  await expect(dialog).toContainText("sem lotes e sem configuração de venda");
  await dialog.getByRole("button", { name: "Cancelar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("organizer-ticket-report.png"), fullPage: true });
});

test("organizer finance, account and task destinations remain readable in both themes", async ({ page, context }, info) => {
  test.setTimeout(120000);
  await page.setViewportSize({ width: info.project.name === "desktop" ? 1440 : 320, height: 1000 });
  const routes = [
    ["inicio", "/organizador", "Próximos eventos"],
    ["recebimentos", "/organizador/ingressos/recebimentos", "Recebimentos de ingressos"],
    ["visao-geral", `/organizador/eventos/${ticket}`, "Ações do evento"],
    ["convidados", `/organizador/eventos/${rsvp}/convidados`, "Convidados"],
    ["notificacoes", "/organizador/notificacoes?tipo=pedidos&leitura=nao-lidas", "Central de notificações"],
    ["ajuda", "/organizador/ajuda?situacao=open", "Ajuda e atendimento"],
    ["conta", "/organizador/conta/seguranca", "Privacidade e segurança"],
  ];
  for (const theme of ["light", "dark"]) {
    await context.addCookies([{ name: "cp_app_theme", value: theme, url: origin, sameSite: "Lax" }]);
    await page.emulateMedia({ colorScheme: theme as "light" | "dark", reducedMotion: "reduce" });
    for (const [name, path, heading] of routes) {
      const response = await page.goto(path); expect(response?.ok(), path).toBe(true);
      await expect(page.getByRole("heading", { name: heading, exact: true }).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), path).toBe(true);
      const audit = await new AxeBuilder({ page }).include("#main-content").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
      await writeFile(info.outputPath(`${name}-${theme}-axe.json`), JSON.stringify(audit.violations, null, 2));
      expect(audit.violations.map(violation => violation.id), path).toEqual([]);
      await page.screenshot({ path: info.outputPath(`${name}-${theme}.png`), fullPage: true });
    }
  }
});

test("event toolbar keeps category icons and smoothly fits search and filter actions", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 560 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/organizador/eventos");
  const toolbar = page.locator("[data-events-toolbar]");
  await expect(toolbar).toHaveAttribute("data-compact", "false");
  const categories = toolbar.getByRole("navigation", {name:"Tipo de evento"});
  await expect(categories.getByRole("link")).toHaveCount(3);
  await expect(categories.locator("svg")).toHaveCount(3);
  await expect(toolbar.getByRole("searchbox")).toBeVisible();
  const searchForm = toolbar.getByRole("search", { name: "Buscar eventos" });
  const submit = searchForm.getByRole("button", { name: "Buscar", exact: true });
  const filter = searchForm.getByRole("button", { name: "Filtros" });
  await expect(submit).toBeVisible();
  await expect(filter).toBeVisible();
  const inputBounds = await searchForm.getByRole("searchbox").boundingBox();
  const submitBounds = await submit.boundingBox();
  const filterBounds = await filter.boundingBox();
  expect(inputBounds && submitBounds && filterBounds).toBeTruthy();
  expect(inputBounds!.x + inputBounds!.width).toBeLessThanOrEqual(submitBounds!.x);
  expect(submitBounds!.x + submitBounds!.width).toBeLessThanOrEqual(filterBounds!.x);
  await expect(searchForm.locator("input + svg")).toHaveAttribute("aria-hidden", "true");
  expect(await searchForm.locator("input + svg").evaluate(el => getComputedStyle(el).pointerEvents)).toBe("none");
  await page.evaluate(() => { document.querySelector("#main-content")?.setAttribute("style","min-height: 1800px"); window.scrollTo(0, 500); });
  await expect(toolbar).toHaveAttribute("data-compact", "true");
  await expect(toolbar.getByRole("button", {name:"Abrir busca de eventos"})).toBeVisible();
  await expect(categories.locator("svg").first()).toBeVisible();
  await expect(categories.locator("svg").last()).toBeVisible();
  await expect.poll(() => toolbar.locator(".cp-events-toolbar-row").evaluate(el => getComputedStyle(el).gridTemplateColumns)).toMatch(/100px$/);
  expect(await toolbar.locator(".cp-events-toolbar-row").evaluate(el => getComputedStyle(el).transitionDuration)).not.toBe("0s");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await toolbar.getByRole("button", {name:"Abrir busca de eventos"}).click();
  await expect(toolbar.getByRole("searchbox")).toBeFocused();
  await expect(submit).toBeVisible();
  await toolbar.getByRole("button",{name:"Fechar busca"}).click();
  await page.evaluate(() => window.scrollTo(0,0));
  await expect(toolbar).toHaveAttribute("data-compact","false");
  await expect(submit).toBeVisible();
});
