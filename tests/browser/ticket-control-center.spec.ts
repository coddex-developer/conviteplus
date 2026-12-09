import { expect, test } from "@playwright/test";

const id = "650000000000000000000001";
const base = "http://127.0.0.1:3100";
const path = `/organizador/eventos/${id}/ingressos`;
const publicPath = `/ingressos/${id}`;
const endpoint = `/api/organizador/eventos/${id}/tickets`;

test("organizer shares, takes down and republishes the event without changing its sales settings", async ({ page, context, request }) => {
  await context.addCookies([{ name: "conviteplus_organizer_session", value: "A".repeat(43), url: base }]);
  // Exercise the usable fallback consistently on Chromium and mobile WebKit.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { configurable: true, value: undefined });
  });
  const api = context.request;
  const beforeResponse = await api.get(endpoint);
  expect(beforeResponse.ok()).toBeTruthy();
  const { config: before } = await beforeResponse.json();
  try {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Gestão de ingressos", exact: true })).toBeVisible();
    await expect(page.getByText(/Evento CI ConvitePlus/).first()).toBeVisible();
    await expect(page.getByRole("link", { name: /Pedidos Participantes/ })).toHaveAttribute("href", path + "/participantes");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
    await page.getByRole("button", { name: "Compartilhar", exact: true }).click();
    const share = page.getByRole("dialog");
    await expect(share.getByRole("textbox", { name: "Endereço público do evento" })).toHaveValue(base + publicPath);
    await expect(share.getByRole("link", { name: "WhatsApp" })).toHaveAttribute("href", /https:\/\/wa\.me\/\?text=/);
    await share.getByRole("button", { name: "Fechar" }).click();

    await page.getByRole("link", { name: /Financeiro Recebimentos/ }).click();
    await expect(page.getByRole("link", { name: "Exportar pedidos (CSV)" })).toHaveAttribute("href", new RegExp("event=" + id));
    await page.getByRole("link", { name: /Portaria Scanner/ }).click();
    await expect(page.getByRole("link", { name: "Abrir scanner" })).toHaveAttribute("href", `/organizador/eventos/${id}/portaria`);
    await page.getByRole("link", { name: "Fechar seção" }).click();

    await page.getByRole("button", { name: "Tirar do ar", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Tirar do ar", exact: true }).click();
    await expect(page.getByRole("button", { name: "Publicar novamente", exact: true })).toBeVisible();
    // App Router may stream not-found UI with HTTP 200 after sending the static shell.
    const hiddenPage = await request.get(publicPath);
    expect([200, 404]).toContain(hiddenPage.status());
    expect(await hiddenPage.text()).not.toContain("Evento CI ConvitePlus");
    expect(await (await request.get(`/convite/${id}`)).text()).not.toContain("Evento CI ConvitePlus");
    expect((await (await request.get("/ingressos")).text()).includes("Evento CI ConvitePlus")).toBeFalsy();
    const paused = (await (await api.get(endpoint)).json()).config;
    expect(paused.publicationPausedAt).toBeTruthy();
    for (const key of ["capacity", "allocated", "enabled", "registrationClosesAt", "salesClosedAt", "cancelledAt", "publicListing"]) {
      expect(paused[key]).toEqual(before[key]);
    }
    expect((await api.get(`/organizador/eventos/${id}/portaria`)).status()).toBe(200);
    expect((await api.get(path + "/participantes")).status()).toBe(200);

    await page.getByRole("button", { name: "Publicar novamente", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Publicar novamente", exact: true }).click();
    await expect(page.getByRole("button", { name: "Compartilhar", exact: true })).toBeVisible();
    expect((await request.get(publicPath)).status()).toBe(200);
    const after = (await (await api.get(endpoint)).json()).config;
    expect(after.publicationPausedAt).toBeNull();
    expect(after.registrationClosesAt).toBe(before.registrationClosesAt);
  } finally {
    const restored = await api.post(endpoint, { headers: { Origin: base }, data: { action: before.publicationPausedAt ? "unpublish" : "republish" } });
    expect(restored.status()).toBe(200);
  }
});
