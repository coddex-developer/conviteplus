import { test, expect, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const origin = "http://127.0.0.1:3100";
const roles = [
  { role: "admin", token: "D", home: "/admin", profile: "Meu perfil", profileHref: "/admin/configuracoes/perfil", destination: "Eventos", destinationHref: "/admin/eventos" },
  { role: "organizer", token: "A", home: "/organizador", profile: "Ajustes da conta", profileHref: "/organizador/conta", destination: "Eventos", destinationHref: "/organizador/eventos" },
  { role: "guest", token: "E", home: "/convidado", profile: "Minha conta", profileHref: "/convidado/conta", destination: "Convites", destinationHref: "/convidado/convites" },
] as const;

test.beforeAll(() => {
  const uri = new URL(process.env.MONGODB_URI ?? "");
  if (uri.protocol !== "mongodb:" || uri.hostname !== "127.0.0.1" || uri.port !== "27017" || uri.pathname !== "/conviteplus_ci_browser" || uri.username || uri.password || process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true") throw Error("Refusing non-local AppShell fixture database");
});

async function signIn(context: BrowserContext, role: string, token: string) {
  await context.addCookies([{ name: `conviteplus_${role}_session`, value: token.repeat(43), url: origin, httpOnly: true, sameSite: role === "admin" ? "Strict" : "Lax" }]);
}

for (const account of roles) {
  test(`${account.role} shared shell exposes working search, profile, notifications and theme`, async ({ page, context }) => {
    await signIn(context, account.role, account.token);
    await page.goto(account.home);
    const shell = page.locator(`[data-app-shell="${account.role}"]`);
    await expect(shell).toBeVisible();
    const topbar = shell.locator("[data-shell-topbar]");
    const search = topbar.getByRole("button", { name: "Buscar no painel", exact: true });
    await expect(search).toHaveAttribute("aria-keyshortcuts", "Control+k Meta+k");
    for (const shortcut of ["Control+k", "Meta+k"]) {
      await search.focus();
      await page.keyboard.press(shortcut);
      const dialog = page.getByRole("dialog", { name: "Buscar no painel", exact: true });
      const input = dialog.getByRole("combobox", { name: "Buscar páginas" });
      await expect(input).toBeFocused();
      const options = dialog.getByRole("option");
      const destinations = await options.evaluateAll(nodes => nodes.map(node => node.getAttribute("href")));
      expect(destinations.length).toBeGreaterThan(2);
      expect(destinations.every(href => href?.startsWith(account.home))).toBe(true);
      await input.press("ArrowDown");
      await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
      await expect(input).toHaveAttribute("aria-activedescendant", (await options.nth(1).getAttribute("id"))!);
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(search).toBeFocused();
    }

    const profileButton = topbar.getByRole("button", { name: "Abrir menu de perfil" });
    await profileButton.click();
    const profile = page.getByRole("dialog", { name: "Seu perfil", exact: true });
    await expect(profile.getByRole("link", { name: account.profile, exact: true })).toHaveAttribute("href", account.profileHref);
    await expect(profile.getByRole("button", { name: "Sair da conta" })).toBeEnabled();
    await page.keyboard.press("Escape");
    await expect(profile).not.toBeVisible();
    await expect(profileButton).toBeFocused();

    await topbar.getByRole("button", { name: /^Notificações/ }).click();
    const notifications = page.getByRole("dialog", { name: "Notificações", exact: true });
    await expect(notifications).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(notifications).not.toBeVisible();

    for (const theme of ["Escuro", "Claro"]) {
      await topbar.getByRole("button", { name: "Alterar aparência" }).click();
      const appearance = page.getByRole("group", { name: "Aparência", exact: true });
      await appearance.getByRole("button", { name: theme, exact: true }).click();
      await expect.poll(async () => (await context.cookies()).find(cookie => cookie.name === "cp_app_theme")?.value).toBe(theme === "Escuro" ? "dark" : "light");
      await page.keyboard.press("Escape");
      await expect(appearance).not.toBeVisible();
      const a11y = await new AxeBuilder({ page }).include("[data-shell-topbar]").include("[data-shell-sidebar]").withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
      expect(a11y.violations.map(violation => ({ id: violation.id, targets: violation.nodes.map(node => node.target) }))).toEqual([]);
    }

    await search.click();
    const input = page.getByRole("combobox", { name: "Buscar páginas" });
    // Search deduplicates canonical URLs; the main "Conta" entry owns that URL
    // for guests/organizers, while the profile dialog keeps its descriptive label.
    await input.fill(account.role === "admin" ? account.profile : "Conta Seu painel");
    await expect(page.getByRole("option")).toHaveCount(1);
    await input.press("Enter");
    await expect(page).toHaveURL(origin + account.profileHref);
    await expect(page.getByRole("dialog", { name: "Buscar no painel", exact: true })).not.toBeVisible();
    await expect(shell).toBeVisible();
  });

  test(`${account.role} mobile drawer traps focus, closes on Escape and navigates`, async ({ page, context }) => {
    await signIn(context, account.role, account.token);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(account.home);
    const shell = page.locator(`[data-app-shell="${account.role}"]`);
    await expect(shell.locator("[data-shell-sidebar]")).not.toBeVisible();
    const open = shell.getByRole("button", { name: "Abrir menu", exact: true });
    await open.click();
    const dialog = page.getByRole("dialog", { name: "Menu de navegação", exact: true });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Fechar menu" })).toBeFocused();
    // Focus is assigned before the opening zoom finishes. Measure its settled
    // position, keeping the same strict viewport bounds for every role.
    await dialog.evaluate(async node => { await Promise.all(node.getAnimations().map(animation => animation.finished.catch(() => {}))); });
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.abs(box!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(box!.y)).toBeLessThanOrEqual(2);
    expect(box!.width).toBeLessThanOrEqual(390);
    await page.keyboard.press("Shift+Tab");
    await expect.poll(() => dialog.evaluate(node => node.contains(document.activeElement))).toBe(true);
    const nav = dialog.getByRole("navigation", { name: "Navegação principal" });
    await expect(nav.locator('[aria-current="page"]')).toHaveAttribute("href", account.home);
    if (account.role === "admin") await expect(nav.locator("[data-shell-group]")).toHaveCount(6);
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(open).toBeFocused();
    await open.click();
    if (account.role === "admin") await dialog.getByRole("button", { name: "Usuários e conteúdo", exact: true }).click();
    await dialog.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: account.destination, exact: true }).click();
    await expect(page).toHaveURL(origin + account.destinationHref);
    await expect(dialog).not.toBeVisible();
    await expect(shell).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  });
}

test("organizer manager cannot discover owner receipt destinations in navigation or search", async ({ page, context }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const [token, count] of [["A", 1], ["C", 0]] as const) {
    await signIn(context, "organizer", token);
    await page.goto("/organizador");
    const nav = page.locator("[data-shell-sidebar]").getByRole("navigation", { name: "Navegação principal" });
    await expect(nav.getByRole("link", { name: "Recebimentos de ingressos", exact: true })).toHaveCount(count);
    await page.getByRole("button", { name: "Buscar no painel", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Buscar no painel", exact: true });
    await dialog.getByRole("combobox", { name: "Buscar páginas" }).fill("Recebimentos");
    await expect(dialog.getByRole("option")).toHaveCount(count);
    if (!count) await expect(dialog.getByText("Nenhuma página encontrada. Tente outro nome.")).toBeVisible();
    await page.keyboard.press("Escape");
  }
});

test("admin accordion opens one group at a time, restores the active route and leaves the close control accessible", async ({ page, context }) => {
  await signIn(context, "admin", "D");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  const open = page.getByRole("button", { name: "Abrir menu", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog", { name: "Menu de navegação", exact: true });
  const nav = dialog.getByRole("navigation", { name: "Navegação principal" });
  const commercial = nav.getByRole("button", { name: "Gestão comercial", exact: true });
  const marketing = nav.getByRole("button", { name: "Marketing", exact: true });
  await expect(nav.getByRole("button", { expanded: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Visão geral", exact: true })).toBeVisible();
  await commercial.click();
  await expect(commercial).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("link", { name: "Pagamentos", exact: true })).toBeVisible();
  await marketing.click();
  await expect(commercial).toHaveAttribute("aria-expanded", "false");
  await expect(marketing).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("link", { name: "Pagamentos", exact: true })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Audiência", exact: true })).toBeVisible();
  await marketing.press("Enter");
  await expect(marketing).toHaveAttribute("aria-expanded", "false");
  await nav.getByRole("button", { name: "Usuários e conteúdo" }).click();
  await nav.getByRole("link", { name: "Eventos", exact: true }).click();
  await expect(page).toHaveURL(origin + "/admin/eventos");
  await open.click();
  await expect(nav.getByRole("button", { name: "Usuários e conteúdo" })).toHaveAttribute("aria-expanded", "true");
  await expect(nav.getByRole("link", { name: "Eventos", exact: true })).toHaveAttribute("aria-current", "page");
  await dialog.getByRole("button", { name: "Comunicação", exact: true }).click();
  await dialog.locator("[data-admin-menu-scroll]").evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect(dialog.getByRole("button", { name: "Fechar menu" })).toBeInViewport();
  await dialog.getByRole("button", { name: "Fechar menu" }).click();
  await page.setViewportSize({ width: 1440, height: 900 });
  const desktop = page.locator("[data-shell-sidebar]");
  await expect(desktop.getByRole("button", { name: "Usuários e conteúdo", exact: true })).toHaveAttribute("aria-expanded", "true");
  await desktop.getByRole("button", { name: "Recolher menu lateral" }).click();
  await desktop.getByRole("button", { name: "Marketing", exact: true }).click();
  await expect(desktop.getByRole("link", { name: "Audiência", exact: true })).toBeVisible();
});
