import { test, expect } from "vitest";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { InvitationIcon } from "../components/ui/invitation-icons";

test("invitation icons retain the original rendered SVG after removing the icon dependency", async () => {
  const originals = JSON.parse(await readFile(new URL("./fixtures/invitation-icon-markup.json", import.meta.url), "utf8"));
  for (const [name, markup] of Object.entries(originals)) {
    const className = name === "close" ? "" : name === "loading" ? "size-4 animate-spin" : "size-4";
    expect(renderToStaticMarkup(createElement(InvitationIcon, { name, className }))).toBe(markup);
  }
});
