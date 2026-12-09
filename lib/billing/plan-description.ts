import { plainToRichText, richTextToPlain, validateRichDocument, type RichDocument, type RichNode, type RichMark } from "@/lib/rich-text/document";

export const PLAN_DESCRIPTION_LIMIT = 400;
export const PLAN_DOCUMENT_LIMIT = 24000;
const nodes = new Set(["doc", "paragraph", "text", "hardBreak", "bulletList", "orderedList", "listItem", "heading", "blockquote", "codeBlock", "horizontalRule"]);
const marks = new Set(["bold", "italic", "underline", "strike", "code"]);

export function validatePlanDocument(value: unknown): RichDocument | null {
  const doc = validateRichDocument(value, PLAN_DESCRIPTION_LIMIT);
  if (!doc) return null;
  let count = 0;
  function check(node: RichNode): boolean {
    return ++count <= 250 && nodes.has(node.type) && (node.marks ?? []).every(mark => marks.has(mark.type)) && (node.content ?? []).every(check);
  }
  if (!check(doc) || richTextToPlain(doc).length > PLAN_DESCRIPTION_LIMIT || JSON.stringify(doc).length > PLAN_DOCUMENT_LIMIT) return null;
  return doc;
}

export function decodePlanDocument(value: unknown): RichDocument | null {
  if (typeof value !== "string" || !value || value.length > PLAN_DOCUMENT_LIMIT) return null;
  try { return validatePlanDocument(JSON.parse(value)); } catch { return null; }
}

// Support the formatting previously exposed by the plan Markdown toolbar.
function inline(source: string, active: RichMark[] = []): RichNode[] {
  const pattern = /(\*\*|\+\+|~~|\*)(?=\S)(.+?\S|\S)\1/g;
  const out: RichNode[] = [];
  let end = 0;
  function literal(text: string) { if (text) out.push({ type: "text", text, ...(active.length ? { marks: active } : {}) }); }
  for (const match of source.matchAll(pattern)) {
    const start = match.index!;
    literal(source.slice(end, start));
    const type = ({ "**": "bold", "*": "italic", "++": "underline", "~~": "strike" } as Record<string, string>)[match[1]];
    out.push(...inline(match[2], active.some(mark => mark.type === type) ? active : [...active, { type }]));
    end = start + match[0].length;
  }
  literal(source.slice(end));
  return out;
}

export function planDocumentFromLegacy(description: string): RichDocument {
  const content: RichNode[] = [];
  const paragraph = (text: string): RichNode => ({ type: "paragraph", content: inline(text) });
  for (const line of description.split(/\r?\n/)) {
    const bullet = /^[-*] (.*)$/.exec(line);
    const ordered = /^(\d+)\. (.*)$/.exec(line);
    if (bullet || ordered) {
      const type = bullet ? "bulletList" : "orderedList";
      const item: RichNode = { type: "listItem", content: [paragraph(bullet ? bullet[1] : ordered![2])] };
      const last = content.at(-1);
      if (last?.type === type) last.content!.push(item);
      else content.push({ type, ...(ordered ? { attrs: { start: Number(ordered[1]) } } : {}), content: [item] });
    } else {
      const heading = /^(#{1,3}) (.*)$/.exec(line);
      content.push(heading ? { type: "heading", attrs: { level: heading[1].length }, content: inline(heading[2]) } : paragraph(line));
    }
  }
  return validatePlanDocument({ type: "doc", content }) ?? plainToRichText(description.slice(0, PLAN_DESCRIPTION_LIMIT));
}

export function encodePlanDocument(value: unknown) {
  const doc = validatePlanDocument(value);
  return doc ? { description: richTextToPlain(doc), descriptionRich: JSON.stringify(doc) } : null;
}
