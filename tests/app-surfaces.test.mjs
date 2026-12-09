import { test, expect } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppPage, AppSurface } from "../components/ui/app-surfaces";

test("shared surfaces preserve semantic elements, accessibility and form serialization markup", () => {
  const cases = [
    [AppPage, "main", "premium-page", { id: "main-content", tabIndex: -1 }],
    [AppSurface, "section", "premium-surface", { "aria-label": "Detalhes do evento", "aria-busy": true }],
    [AppSurface, "aside", "premium-surface", { "aria-label": "Caixa de entrada" }],
    [AppSurface, "form", "premium-surface", { id: "credentials", method: "post", action: "/fixture-only", autoComplete: "off" }],
    [AppSurface, "dl", "premium-surface", { "aria-label": "Configuração do pagamento" }],
  ];
  for (const [Component, as, compatibility, attributes] of cases) {
    const children = createElement("input", { type: "hidden", name: "organization", value: "isolated-fixture", readOnly: true });
    const props = { ...attributes, className: "space-y-4 p-5", style: { minWidth: 0 }, children };
    const before = renderToStaticMarkup(createElement(as, { ...props, className: compatibility + " " + props.className }));
    const after = renderToStaticMarkup(createElement(Component, { ...props, as }));
    expect(after).toBe(before);
  }
});
