import { relative, sep } from "node:path";
import { boundaryViolation } from "./audit-feature-boundaries.mjs";

export const featureBoundaries = {
  rules: {
    imports: {
      meta: {
        type: "problem",
        schema: [],
        messages: { forbidden: "{{reason}} ({{specifier}})" },
      },
      create(context) {
        const file = relative(process.cwd(), context.filename).split(sep).join("/");
        const inspect = node => {
          if (typeof node?.value !== "string") return;
          const reason = boundaryViolation(file, node.value);
          if (reason) context.report({ node, messageId: "forbidden", data: { reason, specifier: node.value } });
        };
        return {
          ImportDeclaration: node => inspect(node.source),
          ExportNamedDeclaration: node => inspect(node.source),
          ExportAllDeclaration: node => inspect(node.source),
          ImportExpression: node => inspect(node.source),
          TSExternalModuleReference: node => inspect(node.expression),
          CallExpression: node => { if (node.callee.type === "Identifier" && node.callee.name === "require") inspect(node.arguments[0]); },
        };
      },
    },
  },
};
