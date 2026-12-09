import nodemailer from "nodemailer";
import { applyBrandLogo } from "@/lib/email-brand";
import type { SmtpEncryption, SmtpSettings } from "@/lib/admin-settings";

export type SmtpConfigInput = {
  fromEmail: string;
  fromName: string;
  host: string;
  port: number;
  encryption: SmtpEncryption;
  username: string;
  password: string;
};

export type SmtpTestResult = {
  success: boolean;
  message: string;
};

export function isAllowedSmtpDestination(host: string, port: number, encryption: SmtpEncryption) {
  const allowed = ["smtp.hostinger.com", process.env.SMTP_HOST, ...(process.env.SMTP_ALLOWED_HOSTS ?? "").split(",")]
    .map((value) => value?.trim().toLowerCase()).filter(Boolean);
  return allowed.includes(host.trim().toLowerCase()) && (encryption === "ssl" ? port === 465 : port === 587);
}

function baseTransporterOptions(config: SmtpConfigInput) {
  return {
    host: config.host,
    port: config.port,
    secure: config.encryption === "ssl",
    requireTLS: config.encryption === "starttls",
    auth: config.username
      ? { user: config.username, pass: config.password }
      : undefined,
    connectionTimeout: 12_000,
    greetingTimeout: 12_000,
    socketTimeout: 20_000,
  };
}

function createTransporter(config: SmtpConfigInput) {
  if (!isAllowedSmtpDestination(config.host, config.port, config.encryption)) throw new Error("Transporte SMTP não autorizado.");
  return nodemailer.createTransport(baseTransporterOptions(config));
}

export function describeSmtpError(error: unknown) {
  if (typeof error !== "object" || error === null) {
    return "Não foi possível enviar o e-mail. Tente novamente.";
  }
  const err = error as {
    code?: string;
    responseCode?: number;
    response?: string;
    command?: string;
    message?: string;
  };
  const code = err.code ?? "";
  const responseCode = err.responseCode ?? 0;

  if (code === "EAUTH" || responseCode === 535 || responseCode === 534) {
    return "Falha de autenticação SMTP. Verifique o usuário e a senha informados.";
  }
  if (responseCode === 530) {
    return "O servidor exige uma conexão segura (STARTTLS ou SSL). Ajuste o tipo de criptografia e a porta.";
  }
  if (
    code === "ESOCKET" ||
    code === "ECONNECTION" ||
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "EDNS" ||
    code === "ENOTFOUND"
  ) {
    return "Não foi possível conectar ao servidor SMTP. Verifique o host, a porta e o tipo de criptografia.";
  }
  if (code === "ECONNRESET") {
    return "A conexão com o servidor SMTP foi interrompida. Verifique a porta e o tipo de criptografia.";
  }
  if (/certificate|self.signed|tls/i.test(err.message ?? "")) {
    return "Problema no certificado TLS do servidor SMTP. Verifique o tipo de criptografia.";
  }
  return "O servidor SMTP recusou ou não confirmou a operação. Confira o transporte e tente novamente.";
}

export async function sendTestEmail(
  config: SmtpConfigInput,
  testEmail: string,
): Promise<SmtpTestResult> {
  const transporter = createTransporter(config);
  try {
    await transporter.verify();
    const info = await transporter.sendMail({
      from: { name: config.fromName, address: config.fromEmail },
      to: testEmail,
      subject: "Teste de e-mail — ConvitePlus",
      text: "Este é um e-mail de teste do ConvitePlus. Se você recebeu esta mensagem, o servidor SMTP está configurado corretamente.",
      html: await applyBrandLogo('<div style="font-family:Arial,sans-serif;color:#1a1a1a;"><!--conviteplus-logo--><p>Este é um e-mail de teste. Se você recebeu esta mensagem, o servidor SMTP está configurado corretamente.</p></div>'),
    });
    return {
      success: true,
      message: `Teste enviado com sucesso${info.messageId ? ` (ID ${info.messageId})` : ""}.`,
    };
  } catch (error) {
    return { success: false, message: describeSmtpError(error) };
  } finally {
    transporter.close();
  }
}

export async function verifySmtpConnection(
  config: SmtpConfigInput,
): Promise<SmtpTestResult> {
  if (!isAllowedSmtpDestination(config.host, config.port, config.encryption)) {
    return { success: false, message: "Configure um servidor SMTP autorizado e sua porta TLS." };
  }
  const transporter = createTransporter(config);
  try {
    await transporter.verify();
    return { success: true, message: "Conexão SMTP verificada com sucesso." };
  } catch (error) {
    return { success: false, message: describeSmtpError(error) };
  } finally {
    transporter.close();
  }
}

export async function sendNotificationEmail(
  config: Pick<SmtpSettings, "fromEmail" | "fromName" | "host" | "port" | "encryption" | "username" | "password">,
  payload: { to: string; subject: string; text: string; html: string },
) {
  const transporter = createTransporter({
    fromEmail: config.fromEmail,
    fromName: config.fromName,
    host: config.host,
    port: config.port,
    encryption: config.encryption,
    username: config.username,
    password: config.password,
  });
  try {
    const info = await transporter.sendMail({
      from: { name: config.fromName, address: config.fromEmail },
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: await applyBrandLogo(payload.html),
    });
    return info;
  } finally {
    transporter.close();
  }
}

export function isSmtpConfigured(config: Pick<SmtpSettings, "host" | "port" | "username" | "password">) {
  return Boolean(config.host && config.port && config.username && config.password);
}

export type BatchEmailPayload = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type BatchEmailResult = {
  to: string;
  status: "sent" | "failed";
  error?: string;
};

const CONNECTION_ERROR_CODES = new Set([
  "EAUTH",
  "ECONNECTION",
  "ECONNREFUSED",
  "EDNS",
  "ENOTFOUND",
  "ESOCKET",
  "ETIMEDOUT",
  "ECONNRESET",
]);

function isConnectionLevelError(error: unknown) {
  const code =
    typeof error === "object" && error !== null
      ? ((error as { code?: string }).code ?? "")
      : "";
  return CONNECTION_ERROR_CODES.has(code);
}

/**
 * Envia várias mensagens reaproveitando uma única conexão SMTP. Falhas são
 * registradas por destinatário; erros de conexão/autenticação interrompem a
 * fila para não repetir a mesma falha em todos os endereços.
 */
export async function sendNotificationEmailBatch(
  config: Pick<
    SmtpSettings,
    "fromEmail" | "fromName" | "host" | "port" | "encryption" | "username" | "password"
  >,
  payloads: BatchEmailPayload[],
  beforeSend?: (payload: BatchEmailPayload) => Promise<boolean>,
): Promise<BatchEmailResult[]> {
  const transporter = createTransporter({
    fromEmail: config.fromEmail,
    fromName: config.fromName,
    host: config.host,
    port: config.port,
    encryption: config.encryption,
    username: config.username,
    password: config.password,
  });
  const results: BatchEmailResult[] = [];

  try {
    for (let index = 0; index < payloads.length; index += 1) {
      const payload = payloads[index];
      try {
        const html = await applyBrandLogo(payload.html);
        if (beforeSend && !await beforeSend(payload)) continue;
        await transporter.sendMail({
          from: { name: config.fromName, address: config.fromEmail },
          to: payload.to,
          subject: payload.subject,
          text: payload.text,
          html,
        });
        results.push({ to: payload.to, status: "sent" });
      } catch (error) {
        const message = describeSmtpError(error);
        results.push({ to: payload.to, status: "failed", error: message });

        if (isConnectionLevelError(error)) {
          for (const pending of payloads.slice(index + 1)) {
            results.push({ to: pending.to, status: "failed", error: message });
          }
          break;
        }
      }
    }
  } finally {
    transporter.close();
  }

  return results;
}
