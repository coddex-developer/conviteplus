import { relative } from "node:path";

// These render saved InvitationDesign values or their frozen presentation.
// Their appearance is governed by the immutable invitation visual gate.
export const preservedInvitationFiles = new Set([
  "components/invitation-view.tsx",
  "components/invitation-appearance.tsx",
  "components/invitation-opening.tsx",
  "components/confirmation-effect.tsx",
  "components/fireworks-effect.tsx",
  "components/gift-type-icon.tsx",
]);

const palette = /\b(?:bg|text|border|ring|outline|shadow|from|via|to|fill|stroke|accent|decoration|divide|caret|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)\b/;
const surface = /\bpremium-(?:page|surface)\b/;
const hex = /#(?:[\da-fA-F]{8}|[\da-fA-F]{6}|[\da-fA-F]{4}|[\da-fA-F]{3})\b/;
const googleColors = new Set(["#EA4335", "#4285F4", "#FBBC05", "#34A853"]);

function documentedMediaValue(path, node, value) {
  const parent = node.parent;
  // Literal SVG paint belongs to the opt-in themed invitation illustrations,
  // not app surfaces or status colors. Keep all other token checks active.
  if (["components/invitation-theme-art.tsx", "components/themed-invitation-opening.tsx"].includes(path) && parent?.type === "JSXAttribute" && ["fill", "stroke"].includes(parent.name.name)) return true;
  // Gradient stops are also part of the original SVG illustration, never UI chrome.
  if (path === "components/invitation-theme-art.tsx" && parent?.type === "JSXAttribute" && parent.name.name === "stopColor" && parent.parent?.name?.name === "stop") return true;
  // Official third-party artwork, not an application status or surface color.
  if (path === "components/auth/email-login-form.tsx" && parent?.type === "JSXAttribute" && parent.name.name === "fill" && googleColors.has(value)) return true;
  // A color-input example is user-editable content, never a CSS value.
  if (path === "components/organizer/studio-visual-selectors.tsx" && parent?.type === "JSXAttribute" && parent.name.name === "placeholder" && value === "#000000") return true;
  // Preview fixture deliberately exercises a fixed, protected invitation palette.
  if (path === "app/dev/ui/control-contracts.tsx" && parent?.type === "Property" && parent.key.value === "--rsvp-accent" && value === "#315bb1") return true;
  // White is encoded into the newly uploaded raster, independent of light/dark UI.
  if (["components/organizer/profile-photo-crop.tsx", "components/organizer/studio-image-crop.tsx"].includes(path) && parent?.type === "AssignmentExpression" && parent.left.type === "MemberExpression" && parent.left.property.name === "fillStyle" && value === "#ffffff") return true;
  return false;
}

export const designTokens = {
  rules: {
    colors: {
      meta: {
        type: "problem",
        docs: { description: "Use semantic UI tokens; preserve only explicit invitation/media contracts." },
        schema: [],
        messages: { palette: "Use a semantic app-* token instead of the raw palette {{color}}.", hex: "Use a semantic CSS token instead of the literal UI color {{color}}.", surface: "Use AppPage or AppSurface with its semantic as prop instead of {{name}}." },
      },
      create(context) {
        const path = relative(context.cwd, context.filename).replaceAll("\\", "/");
        if (preservedInvitationFiles.has(path)) return {};
        function inspect(node, value) {
          if (typeof value !== "string") return;
          const rawPalette = value.match(palette);
          if (rawPalette) context.report({ node, messageId: "palette", data: { color: rawPalette[0] } });
          const rawHex = value.match(hex);
          if (rawHex && !documentedMediaValue(path, node, value)) context.report({ node, messageId: "hex", data: { color: rawHex[0] } });
          const rawSurface = value.match(surface);
          if (rawSurface) context.report({ node, messageId: "surface", data: { name: rawSurface[0] } });
        }
        return { Literal: node => inspect(node, node.value), TemplateElement: node => inspect(node, node.value.cooked) };
      },
    },
  },
};
