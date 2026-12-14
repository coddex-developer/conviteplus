import { EMAIL_BODY_LIMIT, decodeEmailDocument, emailDocumentVariables, isVisualEmailBody, renderEmailDocument } from "./email-template-document";

export type EmailTemplateKey = "confirmed" | "maybe" | "declined";

export const EMAIL_TEMPLATE_KEYS: EmailTemplateKey[] = [
  "confirmed",
  "maybe",
  "declined",
];

export type EmailTemplate = {
  subject: string;
  body: string;
};

export type EmailTemplateMap = Record<EmailTemplateKey, EmailTemplate>;

export const EMAIL_VARIABLES = [
  { name: "nome_convidado", description: "Nome do convidado" },
  { name: "nome_evento", description: "Nome do evento" },
  { name: "data_evento", description: "Data do evento" },
  { name: "horario_evento", description: "Horário do evento" },
  { name: "local_evento", description: "Endereço do evento" },
  { name: "prazo_confirmacao", description: "Prazo final de confirmação" },
  { name: "link_convite", description: "Link do convite do evento" },
  { name: "link_dashboard", description: "Link da área do convidado" },
  { name: "nome_organizador", description: "Nome do organizador" },
  { name: "contato_organizador", description: "Contato do organizador" },
] as const;

export const VARIABLE_NAMES = EMAIL_VARIABLES.map((variable) => variable.name);

export const REQUIRED_VARIABLES: Record<EmailTemplateKey, string[]> = {
  confirmed: [
    "nome_convidado",
    "nome_evento",
    "data_evento",
    "horario_evento",
    "local_evento",
  ],
  maybe: ["nome_convidado", "nome_evento", "data_evento", "prazo_confirmacao"],
  declined: ["nome_convidado", "nome_evento"],
};

export const EMAIL_TEMPLATE_LABELS: Record<EmailTemplateKey, string> = {
  confirmed: "Lembrete de evento próximo",
  maybe: "Lembrete de confirmação",
  declined: "Convite ainda disponível",
};

export const EMAIL_TEMPLATE_DESCRIPTIONS: Record<EmailTemplateKey, string> = {
  confirmed: "Enviado para convidados que confirmaram presença.",
  maybe: "Enviado para convidados que ainda estão em dúvida.",
  declined: "Enviado para convidados que informaram que não vão.",
};

export const DEFAULT_EMAIL_TEMPLATES: EmailTemplateMap = {
  confirmed: {
    subject: "Está chegando! Seu evento no ConvitePlus está próximo.",
    body: [
      "Olá, {{nome_convidado}}!",
      "",
      "Estamos passando para lembrar que o evento **{{nome_evento}}** está chegando!",
      "",
      "Sua presença já está confirmada e estamos ansiosos para compartilhar esse momento com você.",
      "",
      "📅 Data: {{data_evento}}",
      "",
      "🕒 Horário: {{horario_evento}}",
      "",
      "📍 Local: {{local_evento}}",
      "",
      "Acesse seu convite para consultar os detalhes do evento.",
      "",
      "Esperamos você!",
      "",
      "Equipe ConvitePlus.",
    ].join("\n"),
  },
  maybe: {
    subject: "Ainda dá tempo de confirmar sua presença!",
    body: [
      "Olá, {{nome_convidado}}!",
      "",
      'Percebemos que sua resposta para o evento **{{nome_evento}}** ainda está como "Talvez".',
      "",
      "Gostaríamos muito de contar com sua presença!",
      "",
      "Você ainda pode acessar seu convite e atualizar sua resposta.",
      "",
      "📅 Data do evento: {{data_evento}}",
      "",
      "⏰ Prazo final para confirmação: {{prazo_confirmacao}}",
      "",
      "Após essa data, qualquer alteração deverá ser combinada diretamente com o organizador do evento.",
      "",
      "Não deixe para a última hora!",
      "",
      "Equipe ConvitePlus.",
    ].join("\n"),
  },
  declined: {
    subject: "Seu convite continua de pé!",
    body: [
      "Olá, {{nome_convidado}}!",
      "",
      "Entendemos que talvez você não consiga participar do evento **{{nome_evento}}**.",
      "",
      "Mas gostaríamos de lembrar que seu convite continua de pé!",
      "",
      "Caso seus planos mudem, ainda dá tempo de atualizar sua resposta e confirmar sua presença, respeitando o prazo estabelecido pelo organizador.",
      "",
      "Será muito bom contar com você!",
      "",
      "Acesse seu convite para atualizar sua resposta.",
      "",
      "Equipe ConvitePlus.",
    ].join("\n"),
  },
};

export type EmailRenderVariables = {
  nome_convidado: string;
  nome_evento: string;
  data_evento: string;
  horario_evento: string;
  local_evento: string;
  prazo_confirmacao: string;
  link_convite: string;
  link_dashboard: string;
  nome_organizador: string;
  contato_organizador: string;
};

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function emailBodyToHtml(body: string) {
  const escaped = escapeHtml(body);
  const withLinks = escaped.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" style="color:#5b46e0;text-decoration:underline;">$1</a>',
  );
  const withBold = withLinks.replace(
    /\*\*([^*]+)\*\*/g,
    "<strong>$1</strong>",
  );
  return withBold.replace(/\n/g, "<br/>");
}

const PRIMARY_COLOR = "#5b46e0";
const TEXT_COLOR = "#1a1a1a";
const MUTED_COLOR = "#6b6b76";

export const DEFAULT_EMAIL_BUTTON_LABEL = "Acessar meu convite";
export const DEFAULT_EMAIL_BUTTON_URL = "{{link_convite}}";

export function isValidEmailButtonUrl(value: string) {
  return /^https?:\/\/[^\s]+$/i.test(value.trim());
}

export function buildEmailHtml(
  bodyHtml: string,
  linkConvite: string,
  options?: { buttonLabel?: string; logoOrigin?: string; hideFooter?: boolean },
) {
  const safeLink = escapeHtml(linkConvite || "");
  let logoUrl = "";
  if (options?.logoOrigin) {
    try {
      const url = new URL("/api/public/brand-logo?variant=email", options.logoOrigin);
      if (url.protocol === "https:" || url.protocol === "http:") logoUrl = escapeHtml(url.href);
    } catch { /* Keep the accessible text mark if no application URL is available. */ }
  }
  const buttonLabel = escapeHtml(
    options?.buttonLabel?.trim() || DEFAULT_EMAIL_BUTTON_LABEL,
  );
  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>ConvitePlus</title></head>',
    '<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:' +
      TEXT_COLOR +
      ';">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:24px 12px;">',
    '<tr><td align="center">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e8e8ee;border-radius:14px;overflow:hidden;">',
    '<tr><td style="height:6px;background-color:' +
      PRIMARY_COLOR +
      ';font-size:0;">&nbsp;</td></tr>',
    '<tr><td style="padding:28px 28px 8px;">',
    logoUrl
      ? '<img src="' + logoUrl + '" alt="ConvitePlus" width="120" style="display:block;max-width:100%;height:auto;" />'
      : '<span style="font-size:20px;font-weight:700;color:' +
        PRIMARY_COLOR +
        ';">Convite<span style="color:#1a1a1a;">Plus</span></span>',
    "</td></tr>",
    '<tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;color:' +
      TEXT_COLOR +
      ';">',
    bodyHtml,
    "</td></tr>",
    safeLink
      ? '<tr><td style="padding:24px 28px 4px;"><a href="' +
        safeLink +
        '" style="display:inline-block;background-color:' +
        PRIMARY_COLOR +
        ';color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:10px;">' +
        buttonLabel +
        "</a></td></tr>"
      : "",
    options?.hideFooter ? "" : '<tr><td style="padding:28px 28px 32px;color:' +
      MUTED_COLOR +
      ';font-size:12px;line-height:1.6;border-top:1px solid #f0f0f4;">Você está recebendo este e-mail porque está associado a um evento no ConvitePlus. Para gerenciar suas preferências de notificações, acesse sua área de convidado.</td></tr>',
    "</table>",
    "</td></tr>",
    "</table>",
    "</body></html>",
  ].join("");
}

function collectTemplateVariables(value: string) {
  const variables = new Set<string>();
  const pattern = /\{\{\s*([a-z_]+)\s*\}\}/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(value)) !== null) {
    variables.add(match[1]);
  }
  return variables;
}

export function validateEmailTemplate(
  template: EmailTemplate,
  type: EmailTemplateKey,
) {
  const issues: string[] = [];
  const visual = isVisualEmailBody(template.body);
  const document = decodeEmailDocument(template.body);
  if ((visual && !document) || (!visual && template.body.length > EMAIL_BODY_LIMIT)) issues.push("O conteúdo da mensagem é inválido ou excede o limite permitido.");
  const used = new Set<string>([
    ...collectTemplateVariables(template.subject),
    ...(document ? emailDocumentVariables(document) : collectTemplateVariables(template.body)),
  ]);

  for (const variable of used) {
    if (!VARIABLE_NAMES.includes(variable as (typeof VARIABLE_NAMES)[number])) {
      issues.push(`Variável desconhecida: {{${variable}}}`);
    }
  }

  for (const required of REQUIRED_VARIABLES[type]) {
    if (!used.has(required)) {
      issues.push(`Inclua a informação obrigatória: ${EMAIL_VARIABLES.find(variable => variable.name === required)?.description ?? required}.`);
    }
  }

  if (template.subject.length > 300) issues.push("O assunto pode ter até 300 caracteres.");
  if (!template.subject.trim()) {
    issues.push("Informe o assunto do e-mail.");
  }
  if (!template.body.trim() || (document && !renderEmailDocument(document).text.trim())) {
    issues.push("Informe o conteúdo da mensagem.");
  }

  return { valid: issues.length === 0, issues };
}

export function renderEmailTemplate(
  template: EmailTemplate,
  variables: EmailRenderVariables,
) {
  const substitute = (value: string) =>
    value.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_, name: string) => {
      if (!(name in variables)) return `{{${name}}}`;
      return String(
        (variables as unknown as Record<string, string>)[name] ?? "",
      );
    });

  const subject = substitute(template.subject);
  const document = decodeEmailDocument(template.body);
  if (isVisualEmailBody(template.body) && !document) throw new Error("Modelo visual inválido.");
  const used = new Set([...collectTemplateVariables(template.subject), ...(document ? emailDocumentVariables(document) : collectTemplateVariables(template.body))]);
  const visualContent = document ? renderEmailDocument(document, variables) : null;
  const text = visualContent?.text ?? substitute(template.body);

  const requiredAll = new Set<string>([
    ...REQUIRED_VARIABLES.confirmed,
    ...REQUIRED_VARIABLES.maybe,
    ...REQUIRED_VARIABLES.declined,
  ]);
  for (const name of requiredAll) {
    if (
      used.has(name) &&
      !(variables as unknown as Record<string, string>)[name]
    ) {
      throw new Error(
        `A variável obrigatória {{${name}}} não possui valor para este envio.`,
      );
    }
  }

  return {
    subject,
    text,
    html: visualContent
      ? buildEmailHtml(visualContent.html, "", { hideFooter: true, logoOrigin: variables.link_dashboard || variables.link_convite })
      : buildEmailHtml(emailBodyToHtml(text), variables.link_convite, { logoOrigin: variables.link_dashboard || variables.link_convite }),
  };
}


export function resolveEventTemplate(
  event: {
    emailTemplatesCustom?: boolean;
    emailTemplates?: Partial<Record<EmailTemplateKey, EmailTemplate>>;
  },
  type: EmailTemplateKey,
  globalTemplate: EmailTemplate,
): EmailTemplate {
  if (!event.emailTemplatesCustom) return globalTemplate;
  const custom = event.emailTemplates?.[type];
  if (!custom) return globalTemplate;
  if (!custom.subject?.trim() || !custom.body?.trim()) return globalTemplate;
  return { subject: custom.subject, body: custom.body };
}
