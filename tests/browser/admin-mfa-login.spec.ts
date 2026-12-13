import { test, expect } from "@playwright/test";

test("admin MFA accepts pasted and copied six-digit codes on a visible native input", async ({ page }) => {
  let verified: string | undefined;
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { readText: async () => "012 345" },
    });
  });
  await page.route("**/api/auth", async route => {
    const request = route.request();
    if (request.method() === "GET") {
      await route.fulfill({ status: 401, json: { message: "Não autenticado" } });
      return;
    }
    const body = request.postDataJSON();
    if (body.action === "verify") {
      verified = body.code;
      await route.fulfill({ status: 401, json: { message: "Código de teste não aceito" } });
      return;
    }
    await route.fulfill({ status: 200, json: { authenticated: false, mfaRequired: true } });
  });
  await page.goto("/admin/entrar");
  await page.getByLabel("Usuário").fill("admin-fixture");
  await page.getByLabel("Senha").fill("fixture-password");
  await page.getByRole("button", { name: "Continuar", exact: true }).click();

  const input = page.locator("#mfa-code");
  const confirm = page.getByRole("button", { name: "Confirmar acesso" });
  await expect(input).toBeVisible();
  await expect(input).not.toHaveCSS("opacity", "0");
  await expect(confirm).toBeDisabled();
  await input.fill("12a34");
  await expect(input).toHaveValue("1234");
  await input.evaluate(element => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", "987-654");
    element.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  });
  await expect(input).toHaveValue("987654");
  await page.getByRole("button", { name: "Colar código" }).click();
  await expect(input).toHaveValue("012345");
  await expect(confirm).toBeEnabled();
  await confirm.click();
  await expect.poll(() => verified).toBe("012345");
  await expect(input).toHaveValue("");
});
