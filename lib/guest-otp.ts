import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import dbConnect from "@/lib/mongodb";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { resolvePublicAppUrl } from "@/lib/email-variables";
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

// Política específica do fluxo de confirmação de presença no convite:
// no máximo 4 envios por janela de 2 minutos (o envio inicial + 3 reenvios)
// com intervalo mínimo de 30s entre cada envio, evitando sobrecarga de e-mail.
const RSVP_OTP_WINDOW_MS = 2 * 60 * 1000;
const RSVP_OTP_MAX_PER_WINDOW = 4;
const RSVP_OTP_MIN_GAP_MS = 30 * 1000;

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
  const appUrl = resolvePublicAppUrl(await getAdminSettingsRecord()).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const subject = {
    login: "Seu código de acesso — ConvitePlus",
    organizer_login: "Seu código de acesso de organizador — ConvitePlus",
    rsvp: "Seu código de confirmação — ConvitePlus",
    verification: "Seu código de verificação — ConvitePlus",
    recovery: "Seu código de recuperação — ConvitePlus",
    suspended_guest_support: "Código de atendimento — ConvitePlus",
    suspended_organizer_support: "Código de atendimento — ConvitePlus",
  }[purpose];
  const introByPurpose: Partial<Record<OtpPurpose, string>> = {
    organizer_login: "Use o código abaixo para entrar na área do organizador:",
    rsvp: "Use o código abaixo para confirmar sua resposta ao convite:",
    suspended_guest_support: "Use este código exclusivamente para atendimento da conta suspensa. Ele não libera o acesso à conta:",
    suspended_organizer_support: "Use este código exclusivamente para atendimento da conta suspensa. Ele não libera o acesso à conta:",
  };
  const intro = introByPurpose[purpose] ?? "Use o código abaixo para continuar:";
  const plainIntro =
    purpose === "rsvp"
      ? "Seu código de confirmação de presença é"
      : purpose === "suspended_guest_support" || purpose === "suspended_organizer_support"
        ? "Seu código exclusivo de atendimento é"
        : "Seu código de acesso ao ConvitePlus é";
  const html = [
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/></head>',
    '<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:Arial,Helvetica,sans-serif;color:#1a1a1a;">',
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px;">',
    '<tr><td align="center"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border:1px solid #e8e8ee;border-radius:14px;overflow:hidden;">',
    '<tr><td style="padding:28px 28px 8px;font-size:20px;font-weight:700;color:#5b46e0;"><img src="' + appUrl + '/images/logo.png" alt="ConvitePlus" width="120" style="display:block;max-width:100%;height:auto;" /></td></tr>',
    '<tr><td style="padding:16px 28px 8px;font-size:15px;line-height:1.6;">' +
      intro +
      "</td></tr>",
    '<tr><td style="padding:12px 28px;"><span style="display:inline-block;font-size:28px;font-weight:700;letter-spacing:6px;color:#1a1a1a;background:#f4f4f5;border-radius:12px;padding:16px 24px;">' +
      code +
      "</span></td></tr>",
    '<tr><td style="padding:12px 28px 32px;color:#6b6b76;font-size:12px;line-height:1.6;">O código expira em 10 minutos e só pode ser usado uma vez. Se você não solicitou este código, ignore esta mensagem.</td></tr>',
    "</table></td></tr></table></body></html>",
  ].join("");

  await sendNotificationEmail(smtp, {
    to: email,
    subject,
    text: `${plainIntro}: ${code}. Ele expira em 10 minutos.`,
    html,
  });
}

export type OtpRequestResult =
  | { ok: true; retryAfterSec: number; expiresInSec: number }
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
  const pendingOtp = await GuestOtpDB.create({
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
    await GuestOtpDB.updateOne({ _id: pendingOtp._id, consumedAt: null }, { $set: { consumedAt: new Date() } });
    console.error("Erro ao enviar código OTP:", error);
    return { ok: false, message: describeSmtpError(error), status: 502 };
  }

  return { ok: true, retryAfterSec: OTP_RESEND_COOLDOWN_MS / 1000, expiresInSec: OTP_TTL_MS / 1000 };
}

export type RsvpOtpResult =
  | {
      ok: true;
      expiresInSec: number;
      resendAvailableInSec: number;
      remainingResends: number;
    }
  | {
      ok: false;
      message: string;
      retryAfterSec?: number;
      remainingResends?: number;
      status: 429 | 502 | 503;
    };

/**
 * Envia (ou reenvia) o código de confirmação de presença de um convite.
 *
 * Diferente do login, este fluxo tem a própria política de reenvio: até 4
 * envios a cada 2 minutos (o envio inicial + 3 reenvios) e um intervalo mínimo
 * de 30s entre cada envio, para não sobrecarregar o servidor de e-mail.
 */
export async function requestRsvpOtp(email: string, eventId: string, invitationScope?: string): Promise<RsvpOtpResult> {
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
  const recent = (await GuestOtpDB.find({
    email: normalized,
    purpose: "rsvp",
    createdAt: { $gte: new Date(now - RSVP_OTP_WINDOW_MS) },
  })
    .sort({ createdAt: 1 })
    .select("createdAt")
    .lean()) as Array<{ createdAt: Date }>;

  if (recent.length >= RSVP_OTP_MAX_PER_WINDOW) {
    const oldest = recent[0]?.createdAt?.getTime() ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldest + RSVP_OTP_WINDOW_MS - now) / 1000),
    );
    return {
      ok: false,
      message: `Você atingiu o limite de reenvios. Tente novamente em ${retryAfterSec}s.`,
      retryAfterSec,
      remainingResends: 0,
      status: 429,
    };
  }

  const last = (await GuestOtpDB.findOne({
    email: normalized,
    purpose: "rsvp",
  })
    .sort({ createdAt: -1 })
    .select("createdAt")
    .lean()) as { createdAt?: Date } | null;

  if (last?.createdAt) {
    const elapsed = now - last.createdAt.getTime();
    if (elapsed < RSVP_OTP_MIN_GAP_MS) {
      const retryAfterSec = Math.max(
        1,
        Math.ceil((RSVP_OTP_MIN_GAP_MS - elapsed) / 1000),
      );
      return {
        ok: false,
        message: `Aguarde ${retryAfterSec}s antes de reenviar o código.`,
        retryAfterSec,
        remainingResends: Math.max(
          0,
          RSVP_OTP_MAX_PER_WINDOW - recent.length,
        ),
        status: 429,
      };
    }
  }

  const code = generateOtpCode();
  const pendingOtp = await GuestOtpDB.create({
    email: normalized,
    purpose: "rsvp",
    eventId,
    invitationScope: invitationScope ?? null,
    codeHash: hashOtpCode(code),
    expiresAt: new Date(now + OTP_TTL_MS),
    resendAt: new Date(now + RSVP_OTP_MIN_GAP_MS),
    attempts: 0,
  });

  try {
    await sendOtpEmail(normalized, code, "rsvp");
  } catch (error) {
    await GuestOtpDB.updateOne({ _id: pendingOtp._id, consumedAt: null }, { $set: { consumedAt: new Date() } });
    console.error("Erro ao enviar código de confirmação:", error);
    return { ok: false, message: describeSmtpError(error), status: 502 };
  }

  return {
    ok: true,
    expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    resendAvailableInSec: Math.floor(RSVP_OTP_MIN_GAP_MS / 1000),
    remainingResends: Math.max(
      0,
      RSVP_OTP_MAX_PER_WINDOW - (recent.length + 1),
    ),
  };
}

export type OtpVerifyResult =
  | { ok: true }
  | { ok: false; message: string };

export async function verifyOtp(
  email: string,
  purpose: OtpPurpose,
  code: string,
  eventId?: string,
  invitationScope?: string,
): Promise<OtpVerifyResult> {
  await dbConnect();
  const normalized = normalizeOtpEmail(email);

  if (purpose === "rsvp" && !eventId) {
    return { ok: false, message: "Solicite um código pelo link do convite." };
  }

  const latest = await GuestOtpDB.findOne({
    email: normalized,
    purpose,
    ...(eventId ? { eventId, invitationScope: invitationScope ?? null } : {}),
  })
    .sort({ createdAt: -1, _id: -1 })
    .select("+codeHash");

  if (!latest || latest.consumedAt) {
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
  const active = {
    _id: latest._id,
    consumedAt: null,
    expiresAt: { $gt: new Date() },
    attempts: { $lt: OTP_MAX_ATTEMPTS },
  };
  if (!matches) {
    await GuestOtpDB.updateOne(active, { $inc: { attempts: 1 } });
    return { ok: false, message: "Código incorreto. Verifique e tente novamente." };
  }

  const consumed = await GuestOtpDB.updateOne(
    active,
    { $set: { consumedAt: new Date() } },
  );
  return consumed.modifiedCount === 1
    ? { ok: true }
    : { ok: false, message: "O código não está mais disponível. Solicite um novo código." };
}
