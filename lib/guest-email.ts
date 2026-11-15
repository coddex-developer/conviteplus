import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getSmtpSettings } from "@/lib/admin-settings";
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
