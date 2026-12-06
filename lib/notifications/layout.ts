import { BRAND_LOGO_PLACEHOLDER } from "@/lib/email-brand-shared";

const BRAND = "#5b46e0";

export type EmailContent = {
  subject: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
  ctaLabel?: string;
  ctaPath?: string;
  note?: string;
};

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Layout único das notificações do motor: logo oficial, texto escapado, CTA no domínio confiável e versão texto. */
export function renderNotificationEmail(content: EmailContent, origin: string, unsubscribeUrl?: string) {
  const cta = content.ctaPath && content.ctaLabel ? new URL(content.ctaPath, origin).href : "";
  const paragraphs = content.paragraphs
    .map((text) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.7;color:#3f3f4a;">${escapeHtml(text)}</p>`)
    .join("");
  const bullets = content.bullets?.length
    ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 14px;">' +
      content.bullets.map((bullet) =>
        `<tr><td width="22" valign="top" style="font-size:15px;font-weight:700;color:${BRAND};">&#10003;</td><td style="padding:0 0 8px;font-size:14px;line-height:1.6;color:#3f3f4a;">${escapeHtml(bullet)}</td></tr>`).join("") +
      "</table>"
    : "";
  const footer = [
    escapeHtml(content.note ?? "Você recebeu esta mensagem por causa da sua conta de organizador no ConvitePlus."),
    unsubscribeUrl ? `<br/><a href="${escapeHtml(unsubscribeUrl)}" style="color:#6b6b76;">Deixar de receber lembretes opcionais</a>` : "",
  ].join("");
  const html = [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>ConvitePlus</title></head>',
    '<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:32px 12px;"><tr><td align="center">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e8e8ee;border-radius:16px;overflow:hidden;">',
    `<tr><td style="height:6px;background-color:${BRAND};font-size:0;line-height:0;">&nbsp;</td></tr>`,
    `<tr><td style="padding:28px 32px 0;">${BRAND_LOGO_PLACEHOLDER}</td></tr>`,
    `<tr><td style="padding:20px 32px 0;"><h1 style="margin:0;font-size:24px;line-height:1.3;font-weight:700;color:#1a1a1a;">${escapeHtml(content.heading)}</h1></td></tr>`,
    `<tr><td style="padding:14px 32px 0;">${paragraphs}${bullets}</td></tr>`,
    cta ? `<tr><td style="padding:14px 32px 4px;"><a href="${escapeHtml(cta)}" style="display:inline-block;background-color:${BRAND};color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;padding:14px 26px;border-radius:12px;">${escapeHtml(content.ctaLabel ?? "")}</a></td></tr>` : "",
    `<tr><td style="padding:26px 32px 30px;"><div style="border-top:1px solid #f0f0f4;padding-top:18px;font-size:12px;line-height:1.6;color:#8a8a95;">${footer}</div></td></tr>`,
    "</table></td></tr></table></body></html>",
  ].join("");
  const text = [
    content.heading, "", ...content.paragraphs,
    ...(content.bullets ?? []).map((bullet) => `- ${bullet}`),
    ...(cta ? ["", `${content.ctaLabel}: ${cta}`] : []),
    ...(unsubscribeUrl ? ["", `Deixar de receber lembretes opcionais: ${unsubscribeUrl}`] : []),
  ].join("\n");
  return { subject: content.subject, html, text };
}
