import { test, expect } from "@playwright/test";

test("public home exposes the install manifest and registers the notification worker without requiring push permission", async ({ page }) => {
  await page.goto("/");
  const manifestLink = page.locator('link[rel="manifest"]').first();
  await expect(manifestLink).toHaveAttribute("href", /manifest/);
  const href = await manifestLink.getAttribute("href");
  const response = await page.request.get(new URL(href!, page.url()).toString());
  expect(response.ok()).toBeTruthy();
  const manifest = await response.json();
  expect(manifest).toMatchObject({
    id: "/", name: "ConvitePlus", start_url: "/", scope: "/", display: "standalone",
  });
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));

  const supported = await page.evaluate(() => window.isSecureContext && "serviceWorker" in navigator);
  test.skip(!supported, "This browser context does not expose service workers");
  await expect.poll(async () => page.evaluate(async () => {
    const worker = (await navigator.serviceWorker.getRegistration("/"))?.active;
    return worker?.state === "activated" ? new URL(worker.scriptURL).pathname : null;
  }), { timeout: 15000 }).toBe("/notification-sw.js");
});
