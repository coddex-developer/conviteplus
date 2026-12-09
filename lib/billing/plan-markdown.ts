/** Extend only plan descriptions with two inline marks absent from CommonMark.
 * Work on text nodes after Markdown parsing. Never interpret HTML or attributes. */
type PlanNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: Record<string, unknown>;
  children?: PlanNode[];
};

function formatText(node: PlanNode): PlanNode[] {
  const value = node.value ?? "";
  const pattern = /(\+\+|~~)(\S(?:[^\n]*?\S)?)\1/g;
  const result: PlanNode[] = [];
  let end = 0;
  for (const match of value.matchAll(pattern)) {
    const start = match.index!;
    if (start > end) result.push({ type: "text", value: value.slice(end, start) });
    result.push({
      type: "element",
      tagName: match[1] === "++" ? "u" : "s",
      properties: {},
      children: [{ type: "text", value: match[2] }],
    });
    end = start + match[0].length;
  }
  if (!end) return [node];
  if (end < value.length) result.push({ type: "text", value: value.slice(end) });
  return result;
}

export function planInlineFormatting() {
  return (tree: unknown) => {
    function visit(node: PlanNode) {
      if (!node.children || node.tagName === "code" || node.tagName === "pre") return;
      node.children = node.children.flatMap(child => {
        if (child.type === "text") return formatText(child);
        visit(child);
        return [child];
      });
    }
    visit(tree as PlanNode);
  };
}
