import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.beforeEach(async ({ page }) => { test.skip(process.env.VERCEL_ENV !== "preview", "Preview only"); await page.goto("/dev/ui/contracts"); await expect(page.locator("[data-control-contracts]")).toBeVisible(); });

test("select preserves validation, labels, keyboard, controlled state, submission and reset", async ({ page }) => {
  const required = page.getByRole("combobox", { name: "Categoria obrigatória" });
  await page.getByRole("button", { name: "Salvar demonstração" }).click();
  await expect(required).toBeFocused();
  await expect(required).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("[data-control-contracts]").getByRole("alert")).toHaveText("Escolha uma opção para continuar.");
  await required.press("ArrowDown");
  // Popup focus is queued to an animation frame. Wait for the keyboard handoff
  // before sending End, which would otherwise scroll the page in mobile WebKit.
  await expect(page.getByRole("option", { name: "Escolha uma categoria", exact: true })).toBeFocused();
  // Base UI exposes disabled options to keyboard users, but never commits them.
  await expect(page.getByRole("option", { name: "Indisponível" })).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("End");
  await expect(page.getByRole("option", { name: "Indisponível" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(required).toContainText("Escolha uma categoria");
  await expect(required).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("option", { name: "Casamento", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(required).toContainText("Casamento");
  await expect(required).not.toHaveAttribute("aria-invalid", "true");
  const free = page.getByRole("combobox", { name: "Opção livre", exact: true });
  await free.click();
  await page.getByRole("option", { name: "Primeira opção", exact: true }).click();
  const controlled = page.getByRole("combobox", { name: "Opção controlada" });
  await controlled.click();
  await page.getByRole("option", { name: "Beta", exact: true }).click();
  await expect(controlled).toContainText("Beta");
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Novo convite");
  await page.getByRole("checkbox", { name: "Receber avisos" }).uncheck();
  await page.getByRole("radio", { name: "Público", exact: true }).check();
  await page.getByRole("button", { name: "Salvar demonstração" }).click();
  const entries = JSON.parse(await page.getByTestId("submitted").innerText()) as [string,string][];
  expect(entries.filter(([key]) => key === "kind")).toEqual([["kind", "wedding"]]);
  expect(Object.fromEntries(entries)).toMatchObject({ name: "Novo convite", kind: "wedding", uncontrolled: "one", controlled: "beta", visibility: "public", metadata: "preserved", intent: "save" });
  expect(Object.fromEntries(entries)).not.toHaveProperty("notify");
  expect(Object.fromEntries(entries)).not.toHaveProperty("disabled-field");
  await expect(page.getByTestId("blurred")).toHaveText("kind");
  await page.getByRole("button", { name: "Restaurar formulário" }).click();
  await expect(page.getByRole("textbox", { name: "Nome", exact: true })).toHaveValue("Convite");
  await expect(free).toContainText("Segunda opção");
  await expect(required).toContainText("Escolha uma categoria");
  await expect(controlled).toContainText("Beta");
  expect(await page.locator('select[name="controlled"]').inputValue()).toBe("beta");
  await expect(page.getByRole("checkbox", { name: "Receber avisos" })).toBeChecked();
});

test("custom file trigger preserves the native file input and event payload", async ({ page }) => {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Escolher arquivo" }).click();
  const file = await chooser;
  await file.setFiles({ name: "amostra.png", mimeType: "image/png", buffer: Buffer.from("isolated-upload-contract") });
  await expect(page.getByTestId("file")).toHaveText("amostra.png");
  await expect(page.locator(".cp-control-file-name")).toHaveText("amostra.png");
  expect(await page.locator('input[name="attachment"]').evaluate((el: HTMLInputElement) => el.files?.[0]?.name)).toBe("amostra.png");
});

test("shared theme persists on the server, reaches portals and leaves invitation colors unchanged", async ({ page, context, browser }) => {
  const app = page.getByTestId("app-colors");
  const protectedView = page.getByTestId("protected-invitation");
  const protectedColors = () => protectedView.evaluate(el => { const style = getComputedStyle(el); return ["--app-ink", "--app-surface", "--app-brand", "color-scheme"].map(name => style.getPropertyValue(name)); });
  const before = await protectedColors();
  await page.getByRole("button", { name: "Escuro", exact: true }).click();
  await expect(app).toHaveCSS("background-color", "rgb(34, 37, 50)");
  expect(await protectedColors()).toEqual(before);
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect.poll(async () => (await context.cookies()).find(c => c.name === "cp_app_theme")?.value).toBe("dark");
  await page.reload();
  await expect(page.locator("[data-cp-theme]").first()).toHaveAttribute("data-cp-theme", "dark");
  await expect(app).toHaveCSS("background-color", "rgb(34, 37, 50)");
  await page.getByRole("button", { name: "Abrir diálogo de tema" }).click();
  const dialog = page.getByRole("dialog", { name: "Preferências no diálogo" });
  await expect(dialog).toHaveCSS("background-color", "rgb(34, 37, 50)");
  await dialog.getByRole("combobox", { name: "Seleção no diálogo" }).click();
  await expect(page.getByRole("listbox")).toHaveCSS("color", "rgb(243, 244, 248)");
  await page.getByRole("option", { name: "Opção escura", exact: true }).click();
  await expect(dialog.getByRole("combobox")).toContainText("Opção escura");
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  const noScript = await browser.newContext({ javaScriptEnabled: false });
  await noScript.addCookies(await context.cookies());
  const serverPage = await noScript.newPage();
  await serverPage.goto("http://127.0.0.1:3100/dev/ui/contracts");
  await expect(serverPage.locator("[data-cp-theme]").first()).toHaveAttribute("data-cp-theme", "dark");
  await expect(serverPage.getByTestId("app-colors")).toHaveCSS("background-color", "rgb(34, 37, 50)");
  await noScript.close();
  await page.getByRole("button", { name: "Sistema", exact: true }).click();
  await page.emulateMedia({ colorScheme: "light" });
  await expect(app).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(app).toHaveCSS("background-color", "rgb(34, 37, 50)");
  expect(await protectedColors()).toEqual(before);
});

test("shared application controls have accessible names and AA contrast in both themes", async ({ page }) => {
  for (const theme of ["Claro", "Escuro"]) {
    await page.getByRole("button", { name: theme, exact: true }).click();
    const result = await new AxeBuilder({ page }).include("[data-control-contracts]").withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(result.violations.map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }))).toEqual([]);
  }
});
