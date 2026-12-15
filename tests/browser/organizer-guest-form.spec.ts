import { test, expect } from "@playwright/test";

test("manual guest registration exposes assisted response in overview and directory", async ({ page, context }) => {
  const id = "660000000000000000000001";
  const base = `/organizador/eventos/${id}`;
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: "http://127.0.0.1:3100", httpOnly: true, sameSite: "Lax" }]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base);
  await page.getByRole("button", { name: "Adicionar convidado", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Adicionar convidado" });
  await expect(dialog.getByLabel("Nome completo")).toBeVisible();
  await expect(dialog.getByLabel("Telefone / WhatsApp (opcional)")).toBeVisible();
  await dialog.getByLabel("Resposta", { exact: true }).selectOption("confirmed");
  await expect(dialog.getByLabel("Confirmação recebida por")).toBeVisible();
  await expect(dialog.getByLabel("Observação interna (opcional)")).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar", exact: true }).click();
  await page.goto(base + "/convidados");
  const details = page.locator("details").filter({ has: page.locator("summary").getByText("Adicionar convidado", { exact: true }) });
  await details.locator("summary").click();
  await details.getByLabel("Resposta", { exact: true }).selectOption("confirmed");
  await expect(details.getByLabel("Confirmação recebida por")).toBeVisible();
  await expect(details.getByLabel("Observação interna (opcional)")).toBeVisible();
});
