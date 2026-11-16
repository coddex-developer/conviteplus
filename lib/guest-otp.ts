import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import dbConnect from "@/lib/mongodb";
import { getSmtpSettings } from "@/lib/admin-settings";
import {
  describeSmtpError,
  isSmtpConfigured,
  sendNotificationEmail,
} from "@/lib/smtp";
import GuestOtpDB, { type OtpPurpose } from "@/models/GuestOtpDB";

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const OTP_RATE_LIMIT_MAX = 10;

function getOtpSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error("JWT_SECRET deve conter pelo menos 32 bytes");
  }
  return secret;
}

export function normalizeOtpEmail(email: string) {
  return email.trim().toLowerCase();
}

export function generateOtpCode() {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtpCode(code: string) {
  return createHmac("sha256", getOtpSecret())
    .update(`conviteplus:guest-otp:${code}`)
    .digest("hex");
}

async function sendOtpEmail(email: string, code: string, purpose: OtpPurpose) {
  const smtp = await getSmtpSettings();
  const subject =
    purpose === "login"
      ? "Seu código de acesso — ConvitePlus"
      : "Seu código de verificação — ConvitePlus";
  const html = [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/></head>',
    '<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">',
    '<tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e8e8ee;border-radius:14px;overflow:hidden;">',
    '<tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:700;color:#5b46e0;">ConvitePlus</td></tr>',
    '<tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;">Use o código abaixo para continuar:</td></tr>',
    '<tr><td style="padding:12px 28px;"><span style="display:inline-block;font-size:28px;font-weight:700;letter-spacing:6px;color:#1a1a1a;background:#f4f4f5;border-radius:12px;padding:16px 24px;">' +
      code +
      "</span></td></tr>",
    '<tr><td style="padding:12px 28px 32px;color:#6b6b76;font-size:12px;line-height:1.6;">O código expira em 10 minutos e só pode ser usado uma vez. Se você não solicitou este código, ignore esta mensagem.</td></tr>',
    "</table></td></tr></table></body></html>",
  ].join("");

  await sendNotificationEmail(smtp, {
    to: email,
    subject,
    text: `Seu código de acesso ao ConvitePlus é: ${code}. Ele expira em 10 minutos.`,
    html,
  });
}

export type OtpRequestResult =
  | { ok: true; retryAfterSec: number }
  | {
      ok: false;
      message: string;
      retryAfterSec?: number;
      status: 429 | 502 | 503;
    };

export async function requestOtp(
  email: string,
  purpose: OtpPurpose,
): Promise<OtpRequestResult> {
  await dbConnect();
  const normalized = normalizeOtpEmail(email);

  const smtp = await getSmtpSettings();
  if (!isSmtpConfigured(smtp)) {
    return {
      ok: false,
      message: "O envio de códigos ainda não está configurado.",
      status: 503,
    };
  }

  const now = Date.now();
  const latest = await GuestOtpDB.findOne({
    email: normalized,
    purpose,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (latest?.resendAt && latest.resendAt.getTime() > now) {
    const retryAfterSec = Math.ceil((latest.resendAt.getTime() - now) / 1000);
    return {
      ok: false,
      message: `Aguarde ${retryAfterSec}s antes de solicitar outro código.`,
      retryAfterSec,
      status: 429,
    };
  }

  const recentCount = await GuestOtpDB.countDocuments({
    email: normalized,
    createdAt: { $gte: new Date(now - OTP_RATE_LIMIT_WINDOW_MS) },
  });
  if (recentCount >= OTP_RATE_LIMIT_MAX) {
    return {
      ok: false,
      message: "Muitas solicitações recentes. Tente novamente mais tarde.",
      status: 429,
    };
  }

  const code = generateOtpCode();
  await GuestOtpDB.create({
    email: normalized,
    purpose,
    codeHash: hashOtpCode(code),
    expiresAt: new Date(now + OTP_TTL_MS),
    resendAt: new Date(now + OTP_RESEND_COOLDOWN_MS),
    attempts: 0,
  });

  try {
    await sendOtpEmail(normalized, code, purpose);
  } catch (error) {
    console.error("Erro ao enviar código OTP:", error);
    return { ok: false, message: describeSmtpError(error), status: 502 };
  }

  return { ok: true, retryAfterSec: OTP_RESEND_COOLDOWN_MS / 1000 };
}

export type OtpVerifyResult =
  | { ok: true }
  | { ok: false; message: string };

export async function verifyOtp(
  email: string,
  purpose: OtpPurpose,
  code: string,
): Promise<OtpVerifyResult> {
  await dbConnect();
  const normalized = normalizeOtpEmail(email);

  const latest = await GuestOtpDB.findOne({
    email: normalized,
    purpose,
    consumedAt: null,
  })
    .sort({ createdAt: -1 })
    .select("+codeHash");

  if (!latest) {
    return { ok: false, message: "Nenhum código ativo. Solicite um novo código." };
  }
  if (latest.expiresAt.getTime() <= Date.now()) {
    return { ok: false, message: "O código expirou. Solicite um novo código." };
  }
  if (latest.attempts >= OTP_MAX_ATTEMPTS) {
    return { ok: false, message: "Muitas tentativas. Solicite um novo código." };
  }

  const expected = Buffer.from(latest.codeHash);
  const actual = Buffer.from(hashOtpCode(code));
  const matches =
    expected.length === actual.length && timingSafeEqual(expected, actual);
  if (!matches) {
    latest.attempts += 1;
    await latest.save();
    return { ok: false, message: "Código incorreto. Verifique e tente novamente." };
  }

  latest.consumedAt = new Date();
  await latest.save();
  await GuestOtpDB.updateMany(
    {
      email: normalized,
      purpose,
      consumedAt: null,
      _id: { $ne: latest._id },
    },
    { $set: { consumedAt: new Date() } },
  );

  return { ok: true };
}
