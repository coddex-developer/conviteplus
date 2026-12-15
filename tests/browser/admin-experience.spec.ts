import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { resetAdminPilotFixtures } from "../helpers/admin-pilot-fixture.mjs";

const origin = "http://127.0.0.1:3100";
test.beforeEach(async ({ context, page }) => {
  await resetAdminPilotFixtures();
  await context.addCookies([{ name: "conviteplus_admin_session", value: "D".repeat(43), url: origin, httpOnly: true, sameSite: "Strict" }]);
  await page.emulateMedia({reducedMotion:"reduce"});
});

test("admin triage exposes real destinations, retains area filters and supports both themes", async ({ page, context }, info) => {
  test.setTimeout(90000);
  await page.setViewportSize({ width: info.project.name === "desktop" ? 1440 : 320, height: 900 });
  await page.goto("/admin/pendencias");
  await expect(page.getByRole("heading", { name: "Pendências", exact: true })).toBeVisible();
  await expect(page.locator("main").getByRole("link", { name: "Revisar pagamentos", exact: true })).toHaveAttribute("href", "/admin/pagamentos?status=mediation#historico");
  await expect(page.getByRole("heading", { name: "E-mails sem confirmação", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Filtros", exact: true }).click();
  await page.getByRole("dialog").getByRole("combobox").first().click();
  await page.getByRole("option", { name: "Comunicação", exact: true }).click();
  await page.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/pendencias\?area=comunicacao$/);
  await expect(page.getByRole("heading", { name: "Pagamentos em mediação", exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Remover filtro Área: Comunicação", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Remover filtro Área: Comunicação", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/pendencias$/);
  for (const theme of ["light", "dark"] as const) {
    await context.addCookies([{name:"cp_app_theme",value:theme,url:origin,sameSite:"Lax"}]);
    await page.reload();
    await expect(page.locator("[data-cp-theme]").first()).toHaveAttribute("data-cp-theme",theme);
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    const audit = await new AxeBuilder({page}).include("main").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
    expect(audit.violations.map(item => item.id)).toEqual([]);
    await page.screenshot({path:info.outputPath(`admin-pendencias-${theme}.png`),fullPage:true,animations:"disabled"});
  }
  await page.locator("main").getByRole("link",{name:"Abrir chamados",exact:true}).click();
  await expect(page).toHaveURL(/\/admin\/suporte\?situacao=open$/);
  await expect(page.getByRole("link",{name:"Pendências de atendimento",exact:true})).toBeVisible();
});

test("admin account detail returns to the original search and filters", async ({page},info) => {
  await page.setViewportSize({width:info.project.name === "desktop" ? 1440 : 320,height:900});
  const list = "/admin/organizadores?busca=ci-6&status=ativo";
  await page.goto(list);
  await page.locator('main a[href*="/admin/organizadores/"][href*="retorno="]:visible').first().click();
  const back = page.getByRole("link",{name:"Voltar aos organizadores",exact:true});
  await expect(back).toHaveAttribute("href",list);
  await back.click();
  await expect(page).toHaveURL(origin+list);
  await expect(page.getByRole("textbox",{name:"Nome, e-mail ou telefone"})).toHaveValue("ci-6");
  await expect(page.getByRole("button",{name:"Remover filtro Status da conta"})).toBeVisible();
});

test("admin health marks stale data on failure and recovers without a misleading green status", async ({page},info) => {
  const healthy = {status:"healthy",checkedAt:"2026-12-08T12:00:00Z",latencyMs:4,database:"isolated_fixture",collections:1,objects:4,dataSize:1024,indexSize:512,storageSize:2048,documentCollections:[{label:"Eventos",collection:"eventdbs",documents:4}],activity:[{date:"2026-12-08",events:4,guests:0,users:0}]};
  let fail = false;
  // Isolates transport failure in the actual page; no synthetic production data.
  await page.route("**/api/admin/saude",route => route.fulfill({status:fail?503:200,contentType:"application/json",body:JSON.stringify(fail?{message:"Consulta temporariamente indisponível."}:healthy)}));
  await page.goto("/admin/saude");
  await expect(page.getByText("MongoDB respondeu à consulta",{exact:true})).toBeVisible();
  fail = true;
  await page.getByRole("button",{name:"Atualizar",exact:true}).click();
  await expect(page.getByText("Última consulta falhou",{exact:true})).toBeVisible();
  await expect(page.getByText("MongoDB respondeu à consulta",{exact:true})).toHaveCount(0);
  await expect(page.getByText(/Os valores abaixo são da última leitura bem-sucedida/)).toBeVisible();
  fail = false;
  await page.getByRole("button",{name:"Atualizar",exact:true}).click();
  await expect(page.getByText("MongoDB respondeu à consulta",{exact:true})).toBeVisible();
  await page.getByText("Valores da atividade por dia",{exact:true}).click();
  await expect(page.getByRole("table")).toBeVisible();
  const audit=await new AxeBuilder({page}).include(".premium-page").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
  expect(audit.violations.map(item=>item.id)).toEqual([]);
  await page.screenshot({path:info.outputPath("admin-saude-recuperada.png"),fullPage:true});
});

test("admin operational lists and settings remain accessible in both themes", async ({page,context},info) => {
  test.setTimeout(120000);
  await page.setViewportSize({width:info.project.name === "desktop" ? 1440 : 320,height:900});
  const routes = [
    ["configuracoes","Configurações"], ["configuracoes/email","E-mail e SMTP"],
    ["configuracoes/ingressos","Ingressos"], ["logs","Auditoria"],
    ["webhooks","Webhooks"], ["documentacao","Central de Ajuda"],
    ["ingressos?fila=reembolsos#pedidos","ConvitePlus Ingressos"],
  ];
  for (const theme of ["light","dark"] as const) {
    await context.addCookies([{name:"cp_app_theme",value:theme,url:origin,sameSite:"Lax"}]);
    for (const [path,title] of routes) {
      await page.goto("/admin/"+path);
      await expect(page.getByRole("heading",{name:title,exact:true}).first()).toBeVisible();
      if (path === "ingressos?fila=reembolsos#pedidos") {
        const refundFilter = page.getByRole("button", { name: "Remover filtro Fila: Reembolsos solicitados", exact: true });
        await expect(refundFilter).toBeVisible();
        await expect(refundFilter).toContainText("Fila: Reembolsos solicitados");
      }
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      const audit=await new AxeBuilder({page}).include(".premium-page").withTags(["wcag2a","wcag2aa","wcag21a","wcag21aa"]).analyze();
      expect(audit.violations.map(({id,nodes}) => ({id,nodes:nodes.map(({target,html,failureSummary}) => ({target,html,failureSummary}))})),path+" "+theme).toEqual([]);
      await page.screenshot({path:info.outputPath(`admin-${path.replace(/[^a-z]/g,"-")}-${theme}.png`),fullPage:true,animations:"disabled"});
    }
  }
});

test("shared header uses compact mobile search and a non-modal persistent theme menu", async ({ page, context }) => {
  await page.setViewportSize({ width: 320, height: 900 });
  await context.addCookies([{ name: "cp_app_theme", value: "light", url: origin, sameSite: "Lax" }]);
  await page.goto("/admin/pendencias");
  const search = page.getByRole("button", { name: "Buscar no painel" });
  const size = await search.boundingBox();
  expect(size?.width).toBeLessThanOrEqual(48);
  const trigger = page.getByRole("button", { name: "Alterar aparência" });
  await trigger.click();
  const picker = page.getByRole("group", { name: "Aparência" });
  await expect(picker).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(picker.getByRole("button", { name: "Claro", exact: true })).toHaveAttribute("aria-pressed", "true");
  await picker.getByRole("button", { name: "Escuro", exact: true }).click();
  await expect(picker).toHaveCount(0);
  await expect(page.locator("[data-cp-theme]").first()).toHaveAttribute("data-cp-theme", "dark");
  await expect.poll(async () => (await context.cookies()).find(c => c.name === "cp_app_theme")?.value).toBe("dark");
  await page.reload();
  await expect(page.locator("[data-cp-theme]").first()).toHaveAttribute("data-cp-theme", "dark");
  await trigger.click();
  await picker.getByRole("button", { name: "Sistema", exact: true }).click();
  await expect(page.locator("[data-cp-theme]").first()).toHaveAttribute("data-cp-theme", "system");
  await trigger.click();
  await page.keyboard.press("Escape");
  await expect(picker).toHaveCount(0);
  await expect(trigger).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
});


test("help articles keep titles and compact actions inside the card at every viewport", async ({ page }, info) => {
  test.setTimeout(90000);
  const title = "Como criar meu primeiro evento";
  await page.goto("/admin/documentacao?busca=destinat%C3%A1rio+definidos");
  const list = page.getByTestId("help-article-list");
  const article = list.locator("article").filter({ has: page.getByRole("heading", { name: title, exact: true }) });
  await expect(article).toHaveCount(1);
  const edit = article.getByRole("button", { name: "Editar " + title, exact: true });
  await expect(edit).toBeVisible();
  await expect(edit).not.toContainText(title);
  await expect(article.getByRole("link", { name: "Visualizar " + title + " (nova aba)" })).toHaveAttribute("href", "/ajuda/criar-meu-evento");
  for (const width of (info.project.name === "desktop" ? [768, 1440] : [320, 375, 390, 414])) {
    await page.setViewportSize({ width, height: 900 });
    await expect.poll(() => article.evaluate(row => {
      const bounds = row.getBoundingClientRect();
      const heading = row.querySelector("h2")?.getBoundingClientRect();
      return Boolean(heading && heading.width >= 100 && Array.from(row.querySelectorAll("button, a")).every(action => {
        const rect = action.getBoundingClientRect();
        return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1;
      }) && document.documentElement.scrollWidth <= innerWidth + 1);
    })).toBe(true);
    await page.screenshot({ path: info.outputPath("help-articles-" + width + ".png"), fullPage: true, animations: "disabled" });
  }
  await edit.click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: "Editar artigo" })).toBeVisible();
  await expect(page.getByRole("dialog").getByLabel("Título", { exact: true })).toHaveValue(title);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await article.getByRole("button", { name: "Mais opções de " + title }).click();
  await expect(page.getByRole("button", { name: "Remover destaque" })).toBeVisible();
  await page.getByRole("button", { name: "Arquivar artigo", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Arquivar artigo?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("navigation", { name: "Situação dos artigos" }).getByRole("link", { name: "Publicados" }).click();
  await expect(page).toHaveURL(/estado=published/);
  await expect(article).toBeVisible();
});
