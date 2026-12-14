import { describe, expect, it } from "vitest";
import { DEFAULT_EMAIL_TEMPLATES, EMAIL_TEMPLATE_KEYS, renderEmailTemplate, validateEmailTemplate } from "../lib/email-notifications";
import { decodeEmailDocument, encodeEmailDocument, legacyEmailDocument, safeEmailUrl, subjectDocument, plainEmailSubject } from "../lib/email-template-document";

const variables = {
  nome_convidado: "Maria <img src=x onerror=alert(1)>",
  nome_evento: "Festa & amigos",
  data_evento: "25/12/2026",
  horario_evento: "19:00",
  local_evento: "Salão",
  prazo_confirmacao: "20/12/2026",
  link_convite: "https://example.com/convite?id=1&x=2",
  link_dashboard: "https://example.com/convidado",
  nome_organizador: "João",
  contato_organizador: "joao@example.com",
};

describe("visual email templates", () => {
  it("keeps legacy templates working and converts each default to valid visual content", () => {
    for (const key of EMAIL_TEMPLATE_KEYS) {
      const original = DEFAULT_EMAIL_TEMPLATES[key];
      const legacy = renderEmailTemplate(original, variables);
      const body = encodeEmailDocument(legacyEmailDocument(original.body));
      const converted = { ...original, body };
      expect(legacy.html).toContain("Acessar meu convite");
      expect(validateEmailTemplate(converted, key).valid).toBe(true);
      const rendered = renderEmailTemplate(converted, variables);
      expect(rendered.html.match(/Acessar meu convite/g)).toHaveLength(1);
      expect(rendered.html).toContain("&lt;img");
      expect(rendered.html).not.toContain("<img src=x");
      expect(rendered.html).toContain("<strong>Festa &amp; amigos</strong>");
      expect(rendered.text).toContain(variables.link_convite);
    }
  });

  it("renders multiple editable buttons and never injects a duplicate default button", () => {
    const template = DEFAULT_EMAIL_TEMPLATES.declined;
    const doc = legacyEmailDocument(template.body);
    doc.content = (doc.content ?? []).filter(node => node.type !== "emailButton");
    doc.content.push(
      { type: "emailButton", attrs: { label: "Meu convite", href: "{{link_convite}}" } },
      { type: "emailButton", attrs: { label: "Minha área", href: "{{link_dashboard}}" } },
      { type: "emailButton", attrs: { label: "Outro endereço", href: "https://example.org/info" } },
    );
    const result = renderEmailTemplate({ ...template, body: encodeEmailDocument(doc) }, variables);
    expect(result.html).toContain("Meu convite");
    expect(result.html).toContain("Minha área");
    expect(result.html).toContain("https://example.org/info");
    expect(result.html).not.toContain("Acessar meu convite");
    expect(result.html).toContain("id=1&amp;x=2");
    expect(result.text).toContain("https://example.org/info");
  });

  it("allows deleting all action buttons", () => {
    const original = DEFAULT_EMAIL_TEMPLATES.declined;
    const doc = legacyEmailDocument(original.body);
    doc.content = (doc.content ?? []).filter(node => node.type !== "emailButton");
    const result = renderEmailTemplate({ ...original, body: encodeEmailDocument(doc) }, variables);
    expect(result.html).not.toContain("Acessar meu convite");
    expect(result.html).not.toContain('href="https://example.com/convite');
  });

  it("rejects invalid structured documents, unknown variables and unsafe URLs", () => {
    for (const href of ["javascript:alert(1)", "data:text/html,x", "https://example.com/\" onclick=\"x", "https://user:pass@example.com", "{{nome_convidado}}"]) {
      expect(safeEmailUrl(href, true)).toBe(false);
      const doc = { type: "doc", content: [{ type: "emailButton", attrs: { href, label: "Clique" } }] };
      expect(decodeEmailDocument(encodeEmailDocument(doc))).toBeNull();
    }
    expect(decodeEmailDocument(encodeEmailDocument({ type: "doc", content: [{ type: "paragraph", content: [{ type: "emailVariable", attrs: { name: "desconhecida" } }] }] }))).toBeNull();
    expect(validateEmailTemplate({ subject: "Olá", body: "conviteplus-email:v1:invalid" }, "declined").valid).toBe(false);
  });

  it("escapes personalized values and omits unsafe resolved destinations", () => {
    const original = DEFAULT_EMAIL_TEMPLATES.declined;
    const doc = legacyEmailDocument(original.body);
    const result = renderEmailTemplate({ ...original, body: encodeEmailDocument(doc) }, { ...variables, link_convite: "javascript:alert(1)" });
    expect(result.html).not.toContain("javascript:");
    expect(result.html).toContain("&lt;img");
  });

  it("keeps the subject editable without exposing variable syntax", () => {
    const subject = "Olá {{nome_convidado}}, seu convite!";
    expect(plainEmailSubject(subjectDocument(subject))).toBe(subject);
    expect(subjectDocument(subject).content?.[0].content?.[1].type).toBe("emailVariable");
  });
});
