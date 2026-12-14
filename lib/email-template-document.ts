import type { JSONContent } from "@tiptap/core";

// The version prefix distinguishes visual documents from existing Markdown templates.
export const EMAIL_DOCUMENT_PREFIX = "conviteplus-email:v1:";
export const EMAIL_BODY_LIMIT = 10000;
export const EMAIL_DOCUMENT_STORAGE_LIMIT = 60000;
export const EMAIL_FOOTER = "Você está recebendo este e-mail porque está associado a um evento no ConvitePlus. Para gerenciar suas preferências de notificações, acesse sua área de convidado.";
export const EMAIL_LINK_VARIABLES = ["link_convite", "link_dashboard"] as const;
const names = new Set(["nome_convidado", "nome_evento", "data_evento", "horario_evento", "local_evento", "prazo_confirmacao", "link_convite", "link_dashboard", "nome_organizador", "contato_organizador"]);
const token = (name: string) => "{{" + name + "}}";
const tokenPattern = /\{\{\s*([a-z_]+)\s*\}\}/g;
const linkTokens = new Set<string>(EMAIL_LINK_VARIABLES.map(token));
const textNode = (text: string): JSONContent => ({ type: "text", text });

export function safeEmailUrl(value: string, allowVariable = false): boolean {
  if (allowVariable && linkTokens.has(value)) return true;
  if (!/^https?:\/\//i.test(value) || /[\s<>"'\\{}]/.test(value)) return false;
  try {
    const url = new URL(value);
    return Boolean(url.hostname && !url.username && !url.password && ["https:", "http:"].includes(url.protocol));
  } catch { return false; }
}

function validateNode(node: JSONContent, allowed: string[], depth: number): boolean {
  if (!node || typeof node !== "object" || depth > 24 || !allowed.includes(node.type ?? "")) return false;
  const children = node.content ?? [];
  if (!Array.isArray(children)) return false;
  const attrs = node.attrs ?? {};
  if (typeof attrs !== "object" || Array.isArray(attrs)) return false;
  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks) || !["text", "emailVariable"].includes(node.type ?? "")) return false;
    if (!node.marks.every(mark => mark && (["bold", "italic", "underline", "strike"].includes(mark.type ?? "") || (mark.type === "link" && typeof mark.attrs?.href === "string" && safeEmailUrl(mark.attrs.href, true))))) return false;
  }
  const inline = ["text", "emailVariable", "hardBreak"];
  const blocks = ["paragraph", "heading", "bulletList", "orderedList", "emailButton"];
  switch (node.type) {
    case "doc": return children.length > 0 && children.every(n => validateNode(n, blocks, depth + 1));
    case "paragraph": return children.every(n => validateNode(n, inline, depth + 1));
    case "heading": return [1, 2, 3].includes(attrs.level) && children.every(n => validateNode(n, inline, depth + 1));
    case "bulletList":
    case "orderedList": return children.length > 0 && children.every(n => validateNode(n, ["listItem"], depth + 1));
    case "listItem": return children[0]?.type === "paragraph" && children.every(n => validateNode(n, ["paragraph", "bulletList", "orderedList"], depth + 1));
    case "text": return children.length === 0 && typeof node.text === "string" && node.text.length > 0;
    case "emailVariable": return children.length === 0 && typeof attrs.name === "string" && names.has(attrs.name);
    case "hardBreak": return children.length === 0;
    case "emailButton": return children.length === 0 && typeof attrs.label === "string" && attrs.label.trim().length > 0 && attrs.label.length <= 120 && typeof attrs.href === "string" && attrs.href.length <= 2048 && safeEmailUrl(attrs.href, true);
    default: return false;
  }
}

export function encodeEmailDocument(doc: JSONContent): string {
  return EMAIL_DOCUMENT_PREFIX + JSON.stringify(doc);
}

export function isVisualEmailBody(body: string) {
  return body.startsWith(EMAIL_DOCUMENT_PREFIX);
}

export function decodeEmailDocument(body: string): JSONContent | null {
  if (!isVisualEmailBody(body) || body.length > EMAIL_DOCUMENT_STORAGE_LIMIT) return null;
  try {
    const parsed: JSONContent = JSON.parse(body.slice(EMAIL_DOCUMENT_PREFIX.length));
    return validateNode(parsed, ["doc"], 0) && renderEmailDocument(parsed).text.length <= EMAIL_BODY_LIMIT ? parsed : null;
  } catch { return null; }
}

function legacyInline(source: string, marks: NonNullable<JSONContent["marks"]> = []): JSONContent[] {
  const pattern = /(\{\{\s*([a-z_]+)\s*\}\}|\*\*([^*\n]+)\*\*|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\))/g;
  const result: JSONContent[] = [];
  let pos = 0;
  const append = (text: string) => { if (text) result.push({ ...textNode(text), ...(marks.length ? { marks } : {}) }); };
  for (const match of source.matchAll(pattern)) {
    const index = match.index ?? 0;
    append(source.slice(pos, index));
    if (match[2] && names.has(match[2])) result.push({ type: "emailVariable", attrs: { name: match[2] }, ...(marks.length ? { marks } : {}) });
    else if (match[3]) result.push(...legacyInline(match[3], [...marks, { type: "bold" }]));
    else if (match[4] && safeEmailUrl(match[5])) result.push(...legacyInline(match[4], [...marks, { type: "link", attrs: { href: match[5] } }]));
    else append(match[0]);
    pos = index + match[0].length;
  }
  append(source.slice(pos));
  return result;
}

export function subjectDocument(subject: string): JSONContent {
  // Subject is plain text with atomic personalization tags; no Markdown formatting.
  const content: JSONContent[] = [];
  let pos = 0;
  for (const match of subject.matchAll(tokenPattern)) {
    const index = match.index ?? 0;
    if (index > pos) content.push(textNode(subject.slice(pos, index)));
    content.push(names.has(match[1]) ? { type: "emailVariable", attrs: { name: match[1] } } : textNode(match[0]));
    pos = index + match[0].length;
  }
  if (pos < subject.length) content.push(textNode(subject.slice(pos)));
  return { type: "doc", content: [{ type: "paragraph", content }] };
}

export function legacyEmailDocument(body: string): JSONContent {
  const content: JSONContent[] = body.split(/\n/).map(line => ({ type: "paragraph", content: legacyInline(line) }));
  content.push({ type: "emailButton", attrs: { label: "Acessar meu convite", href: "{{link_convite}}" } });
  content.push({ type: "paragraph", content: [textNode(EMAIL_FOOTER)] });
  return { type: "doc", content };
}

export function plainEmailSubject(doc: JSONContent): string {
  return (doc.content ?? []).map(block => (block.content ?? []).map(node =>
    node.type === "emailVariable" ? token(node.attrs?.name ?? "") : node.type === "hardBreak" ? " " : node.text ?? ""
  ).join("")).join(" ").replace(/[\r\n]+/g, " ");
}

function interpolate(value: string, variables?: Record<string, string>) {
  return variables ? value.replace(tokenPattern, (whole, name: string) => names.has(name) ? variables[name] ?? "" : whole) : value;
}

export function emailDocumentVariables(doc: JSONContent): string[] {
  const found = new Set<string>();
  const collect = (value: string) => { for (const match of value.matchAll(tokenPattern)) found.add(match[1]); };
  function visit(node: JSONContent) {
    if (node.type === "emailVariable") found.add(node.attrs?.name ?? "");
    if (node.type === "emailButton") { collect(node.attrs?.href ?? ""); collect(node.attrs?.label ?? ""); }
    if (node.text) collect(node.text);
    for (const mark of node.marks ?? []) if (mark.type === "link") collect(mark.attrs?.href ?? "");
    for (const child of node.content ?? []) visit(child);
  }
  visit(doc);
  return [...found];
}

const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function renderEmailDocument(doc: JSONContent, variables?: Record<string, string>): { html: string; text: string } {
  function render(node: JSONContent): { html: string; text: string } {
    const children = (node.content ?? []).map(render);
    const html = children.map(child => child.html).join("");
    const text = children.map(child => child.text).join("");
    const attrs = node.attrs ?? {};
    switch (node.type) {
      case "text":
      case "emailVariable": {
        const plain = interpolate(node.type === "emailVariable" ? token(attrs.name) : node.text ?? "", variables);
        let formatted = escape(plain);
        for (const mark of node.marks ?? []) {
          if (mark.type === "bold") formatted = "<strong>" + formatted + "</strong>";
          if (mark.type === "italic") formatted = "<em>" + formatted + "</em>";
          if (mark.type === "underline") formatted = "<u>" + formatted + "</u>";
          if (mark.type === "strike") formatted = "<s>" + formatted + "</s>";
          if (mark.type === "link") {
            const href = interpolate(mark.attrs?.href ?? "", variables);
            if (safeEmailUrl(href)) formatted = '<a href="' + escape(href) + '" style="color:#5b46e0;text-decoration:underline;">' + formatted + "</a>";
          }
        }
        return { html: formatted, text: plain };
      }
      case "hardBreak": return { html: "<br/>", text: "\n" };
      case "paragraph": return { html: '<p style="margin:0 0 4px;">' + (html || "&nbsp;") + "</p>", text: text + "\n" };
      case "heading": {
        const tag = "h" + attrs.level;
        return { html: "<" + tag + ' style="margin:12px 0 6px;">' + html + "</" + tag + ">", text: text + "\n" };
      }
      case "bulletList":
      case "orderedList": {
        const tag = node.type === "bulletList" ? "ul" : "ol";
        return { html: "<" + tag + ' style="margin:8px 0;padding-left:24px;">' + html + "</" + tag + ">", text: children.map((child, index) => (tag === "ol" ? (index + 1) + ". " : "• ") + child.text).join("") };
      }
      case "listItem": return { html: "<li>" + html + "</li>", text };
      case "emailButton": {
        const label = interpolate(attrs.label, variables);
        const href = interpolate(attrs.href, variables);
        // A missing/invalid resolved destination is never emitted as a clickable link.
        return { html: safeEmailUrl(href) ? '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:12px 0;"><tr><td bgcolor="#5b46e0" style="border-radius:10px;"><a href="' + escape(href) + '" style="display:inline-block;color:#fff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 22px;border-radius:10px;">' + escape(label) + "</a></td></tr></table>" : '<p>' + escape(label) + "</p>", text: label + (safeEmailUrl(href, !variables) ? ": " + href : "") + "\n" };
      }
      default: return { html, text };
    }
  }
  const result = render(doc);
  return { html: result.html, text: result.text.trim() };
}
