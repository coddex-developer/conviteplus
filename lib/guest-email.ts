import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";

function getTokenSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("JWT_SECRET deve conter pelo menos 32 bytes");
  }
  return secret;
}

export function hashEmailVerificationToken(token: string) {
  return createHmac("sha256", getTokenSecret())
    .update(`conviteplus:guest-email-verification:${token}`)
    .digest("hex");
}

export function createEmailVerificationToken(accountId: string) {
  const random = randomBytes(32).toString("base64url");
  const token = `${accountId}.${random}`;
  return { token, hash: hashEmailVerificationToken(random) };
}

export function splitEmailVerificationToken(token: string) {
  const separator = token.indexOf(".");
  if (separator <= 0 || separator === token.length - 1) return null;
  const accountId = token.slice(0, separator);
  const random = token.slice(separator + 1);
  if (!/^[a-f\d]{24}$/i.test(accountId)) return null;
  return { accountId, random, hash: hashEmailVerificationToken(random) };
}

export function isValidVerificationToken(
  token: string,
  storedHash: string | null | undefined,
) {
  if (!storedHash) return false;
  const expected = Buffer.from(storedHash);
  const actual = Buffer.from(hashEmailVerificationToken(token));
  return (
    expected.length === actual.length && timingSafeEqual(expected, actual)
  );
}

export async function sendEmailVerification(input: {
  email: string;
  name: string;
  token: string;
  publicAppUrl: string;
}) {
  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) return false;

  const verifyUrl = `${input.publicAppUrl}/api/guest/email/verify?token=${encodeURIComponent(input.token)}`;
  const html = [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/></head>',
    '<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">',
    '<tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e8e8ee;border-radius:14px;overflow:hidden;">',
    '<tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:700;color:#5b46e0;">ConvitePlus</td></tr>',
    '<tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;">',
    `Olá, ${input.name}! Confirme seu endereço de e-mail para receber as notificações dos seus eventos no ConvitePlus.`,
    "</td></tr>",
    '<tr><td style="padding:24px 28px 4px;"><a href="' +
      verifyUrl +
      '" style="display:inline-block;background-color:#5b46e0;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:10px;">Confirmar e-mail</a></td></tr>',
    '<tr><td style="padding:28px 28px 32px;color:#6b6b76;font-size:12px;line-height:1.6;">Se você não solicitou esta confirmação, ignore esta mensagem.</td></tr>',
    "</table></td></tr></table></body></html>",
  ].join("");

  await sendNotificationEmail(smtp, {
    to: input.email,
    subject: "Confirme seu e-mail — ConvitePlus",
    text: `Olá, ${input.name}! Confirme seu endereço de e-mail acessando: ${verifyUrl}`,
    html,
  });
  return true;
}

const BRAND_COLOR = "#5b46e0";
const TEXT_COLOR = "#1a1a1a";
const BODY_TEXT_COLOR = "#3f3f4a";
const MUTED_COLOR = "#6b6b76";
const DIVIDER_COLOR = "#f0f0f4";
const PAGE_BACKGROUND = "#f4f4f5";

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function getPublicAppUrl() {
  try {
    const settings = await getAdminSettingsRecord();
    const url =
      settings?.publicAppUrl ||
      process.env.PUBLIC_APP_URL ||
      "http://localhost:3000";
    return url.replace(/\/+$/, "");
  } catch (error) {
    console.error("Erro ao carregar a URL pública do ConvitePlus:", error);
    return (process.env.PUBLIC_APP_URL || "http://localhost:3000").replace(
      /\/+$/,
      "",
    );
  }
}

async function loadSmtpSettings() {
  try {
    return await getSmtpSettings();
  } catch (error) {
    console.error("Erro ao carregar as configurações de SMTP:", error);
    return null;
  }
}

/**
 * Layout compartilhado dos e-mails de conta do convidado (boas-vindas e
 * exclusão). Mantém a identidade visual do ConvitePlus com estilos inline,
 * compatíveis com os principais clientes de e-mail.
 */
function buildGuestAccountEmailHtml(input: {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  ctaLabel: string;
  ctaHref: string;
  note: string;
  footer: string;
}) {
  const paragraphs = input.paragraphs
    .map(
      (paragraph) =>
        '<p style="margin:0 0 12px;font-size:15px;line-height:1.7;color:' +
        BODY_TEXT_COLOR +
        ';">' +
        escapeHtml(paragraph) +
        "</p>",
    )
    .join("");

  const bullets = input.bullets?.length
    ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 14px;">' +
      input.bullets
        .map(
          (bullet) =>
            '<tr><td width="22" valign="top" style="font-size:15px;line-height:1.6;font-weight:700;color:' +
            BRAND_COLOR +
            ';">&#10003;</td><td style="padding:0 0 8px;font-size:14px;line-height:1.6;color:' +
            BODY_TEXT_COLOR +
            ';">' +
            escapeHtml(bullet) +
            "</td></tr>",
        )
        .join("") +
      "</table>"
    : "";

  return [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>ConvitePlus</title></head>',
    '<body style="margin:0;padding:0;background-color:' +
      PAGE_BACKGROUND +
      ";font-family:Arial,Helvetica,sans-serif;color:" +
      TEXT_COLOR +
      ';">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:' +
      PAGE_BACKGROUND +
      ';padding:32px 12px;">',
    '<tr><td align="center">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e8e8ee;border-radius:16px;overflow:hidden;">',
    '<tr><td style="height:6px;background-color:' +
      BRAND_COLOR +
      ';font-size:0;line-height:0;">&nbsp;</td></tr>',
    '<tr><td style="padding:28px 32px 0;"><span style="font-size:20px;font-weight:700;color:' +
      BRAND_COLOR +
      ';">Convite<span style="color:' +
      TEXT_COLOR +
      ';">Plus</span></span></td></tr>',
    '<tr><td style="padding:20px 32px 0;"><h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:700;color:' +
      TEXT_COLOR +
      ';">' +
      escapeHtml(input.heading) +
      "</h1></td></tr>",
    '<tr><td style="padding:14px 32px 0;">' + paragraphs + bullets + "</td></tr>",
    '<tr><td style="padding:14px 32px 4px;"><a href="' +
      escapeHtml(input.ctaHref) +
      '" style="display:inline-block;background-color:' +
      BRAND_COLOR +
      ';color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 26px;border-radius:12px;">' +
      escapeHtml(input.ctaLabel) +
      "</a></td></tr>",
    '<tr><td style="padding:18px 32px 0;font-size:13px;line-height:1.6;color:' +
      MUTED_COLOR +
      ';">' +
      escapeHtml(input.note) +
      "</td></tr>",
    '<tr><td style="padding:26px 32px 30px;"><div style="border-top:1px solid ' +
      DIVIDER_COLOR +
      ';padding-top:18px;font-size:12px;line-height:1.6;color:#8a8a95;">' +
      escapeHtml(input.footer) +
      "</div></td></tr>",
    "</table>",
    '<p style="max-width:600px;margin:16px auto 0;font-size:11px;line-height:1.6;color:#a0a0aa;text-align:center;">ConvitePlus — convites digitais para momentos especiais.</p>',
    "</td></tr>",
    "</table>",
    "</body></html>",
  ].join("");
}

export type GuestAccountEmailOutcome = "sent" | "disabled" | "failed";

/**
 * Envia o e-mail de boas-vindas quando uma conta de convidado é criada.
 * Falhas de SMTP não interrompem o fluxo principal: são registradas em log e
 * reportadas como "failed".
 */
export async function sendGuestWelcomeEmail(input: {
  email: string;
  name?: string | null;
}): Promise<GuestAccountEmailOutcome> {
  const smtp = await loadSmtpSettings();
  if (!smtp) return "failed";
  if (!isSmtpConfigured(smtp)) return "disabled";

  const appUrl = await getPublicAppUrl();
  const dashboardUrl = `${appUrl}/guest/dashboard`;
  const name = input.name?.trim() ?? "";
  const greeting = name ? `Olá, ${name}!` : "Olá!";
  const intro =
    "Sua conta no ConvitePlus foi criada com sucesso. A partir de agora, todos os seus convites ficam organizados em um só lugar.";
  const bullets = [
    "Confirmar presença e atualizar sua resposta quando precisar.",
    "Acompanhar os eventos para os quais foi convidado.",
    "Receber lembretes importantes por e-mail antes de cada evento.",
  ];
  const closing =
    "Acesse sua área para ver seus convites e completar seu perfil. Se precisar de ajuda, fale com o organizador do seu evento.";

  const text = [
    greeting,
    "",
    intro,
    "",
    ...bullets.map((bullet) => `- ${bullet}`),
    "",
    closing,
    "",
    `Acessar minha área: ${dashboardUrl}`,
  ].join("\n");

  const html = buildGuestAccountEmailHtml({
    heading: name ? `Olá, ${name}!` : "Boas-vindas ao ConvitePlus",
    paragraphs: [intro, "Com a sua conta, você pode:", closing],
    bullets,
    ctaLabel: "Acessar minha área",
    ctaHref: dashboardUrl,
    note: "Se você não reconhece este cadastro, entre em contato com o organizador do evento.",
    footer:
      "Você está recebendo este e-mail porque uma conta de convidado foi criada com este endereço no ConvitePlus.",
  });

  try {
    await sendNotificationEmail(smtp, {
      to: input.email,
      subject: "Boas-vindas ao ConvitePlus — sua conta foi criada",
      text,
      html,
    });
    return "sent";
  } catch (error) {
    console.error("Erro ao enviar e-mail de boas-vindas:", error);
    return "failed";
  }
}

/**
 * Confirma a exclusão da conta de convidado e convida o convidado a criar uma
 * nova conta (link para a tela de acesso do convidado).
 */
export async function sendGuestAccountDeletedEmail(input: {
  email: string;
  name?: string | null;
}): Promise<GuestAccountEmailOutcome> {
  const smtp = await loadSmtpSettings();
  if (!smtp) return "failed";
  if (!isSmtpConfigured(smtp)) return "disabled";

  const appUrl = await getPublicAppUrl();
  const loginUrl = `${appUrl}/guest/login`;
  const name = input.name?.trim() ?? "";
  const greeting = name ? `Olá, ${name}.` : "Olá.";

  const paragraphs = [
    `${greeting} Sua conta no ConvitePlus foi excluída com sucesso.`,
    "Todos os dados vinculados à sua conta de convidado foram removidos, incluindo suas respostas aos eventos. Esta ação não pode ser desfeita.",
    "Sentiremos sua falta! Se quiser voltar a acompanhar seus convites, criar uma nova conta leva menos de um minuto.",
  ];

  const text = [
    paragraphs[0],
    "",
    paragraphs[1],
    "",
    paragraphs[2],
    "",
    `Criar uma nova conta: ${loginUrl}`,
  ].join("\n");

  const html = buildGuestAccountEmailHtml({
    heading: "Sua conta foi excluída",
    paragraphs,
    ctaLabel: "Criar uma nova conta",
    ctaHref: loginUrl,
    note: "Se você não solicitou a exclusão da conta, fale com o organizador do evento.",
    footer:
      "Este é um e-mail automático de confirmação de exclusão. Você não receberá novos avisos sobre eventos nesta conta.",
  });

  try {
    await sendNotificationEmail(smtp, {
      to: input.email,
      subject: "Sua conta no ConvitePlus foi excluída",
      text,
      html,
    });
    return "sent";
  } catch (error) {
    console.error("Erro ao enviar e-mail de exclusão de conta:", error);
    return "failed";
  }
}
