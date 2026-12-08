import { createHmac } from "node:crypto";
import { test, expect } from "@playwright/test";

const variables = ["--font-invite-playfair", "--font-invite-cormorant", "--font-invite-dancing", "--font-invite-lora", "--font-geist-sans"];

test("ordinary application pages do not load invitation-only font families", async ({ page }) => {
  await page.goto("/ajuda");
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate((names) => ({
    variables: names.map((name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim()),
    families: Array.from(document.fonts, (face) => face.family),
  }), variables);
  expect(fonts.variables).toEqual(variables.map(() => ""));
  expect(fonts.families.filter((family) => /Playfair|Cormorant|Dancing|Lora/i.test(family))).toEqual([]);
});

test("saved custom invitation fonts still render on the invitation and RSVP panel", async ({ page }) => {
  if (process.env.TICKETING_ISOLATED_TEST_DATABASE !== "true" || !process.env.JWT_SECRET) {
    throw new Error("Isolated invitation fixtures are required");
  }
  const id = "65a00000000000000000001e";
  const token = createHmac("sha256", process.env.JWT_SECRET).update("conviteplus:event-invitation:" + id).digest("base64url");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/convite/" + id + "?token=" + encodeURIComponent(token));
  await page.getByRole("button", { name: "Abrir com um toque" }).click();
  const article = page.locator("article[data-invitation-layout]");
  await expect(article).toBeVisible();
  const fonts = await article.evaluate(async (element, names) => {
    const style = getComputedStyle(element);
    const families = names.map((name) => style.getPropertyValue(name).trim().split(",")[0]);
    const loaded = await Promise.all(families.map((family) => document.fonts.load("400 18px " + family)));
    return { families, loaded: loaded.map((faces) => faces.length),
      title: getComputedStyle(element.querySelector(".invitation-appearance__title")!).fontFamily,
      response: getComputedStyle(document.querySelector(".invitation-rsvp-panel")!).fontFamily };
  }, variables);
  expect(fonts.families.every(Boolean)).toBe(true);
  expect(fonts.loaded.every((count) => count > 0)).toBe(true);
  expect(fonts.title.replaceAll('"', "")).toContain(fonts.families[2].replaceAll('"', ""));
  expect(fonts.response.replaceAll('"', "")).toContain(fonts.families[3].replaceAll('"', ""));
});
