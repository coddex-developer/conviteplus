import { withApiContract } from "@/shared/http/contract";
import { getAdminSession } from "@/lib/admin-auth";
import { getSmtpSettings } from "@/lib/admin-settings";
import { adminAuthorizationError } from "@/lib/admin-auth";
import { isAllowedSmtpDestination, sendTestEmail, type SmtpConfigInput } from "@/lib/smtp";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const TestSchema = z.object({
  fromEmail: z.email().trim().max(254),
  fromName: z.string().trim().max(100),
  host: z.string().trim().min(1).max(255),
  port: z.coerce.number().int().min(1).max(65535),
  encryption: z.enum(["ssl", "starttls"]),
  username: z.string().trim().max(255),
  password: z.string().max(500),
  testEmail: z
    .string()
    .trim()
    .max(254)
    .refine((value) => z.email().safeParse(value).success, {
      message: "Informe um e-mail válido para receber o teste",
    }),
}).strict();

async function handlePOST(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = TestSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      {
        message:
          result.error.issues[0]?.message ??
          "Confira os dados SMTP e o e-mail de teste",
      },
      { status: 400 },
    );
  }

  const config: SmtpConfigInput = {
    fromEmail: result.data.fromEmail,
    fromName: result.data.fromName,
    host: result.data.host,
    port: result.data.port,
    encryption: result.data.encryption,
    username: result.data.username,
    password: result.data.password,
  };

  if (!isAllowedSmtpDestination(config.host, config.port, config.encryption)) {
    return NextResponse.json({ message: "Use um servidor SMTP autorizado com TLS na porta 465 ou STARTTLS na 587." }, { status: 400 });
  }
  if (!config.password) {
    const stored = await getSmtpSettings().catch(() => null);
    if (stored && stored.host.toLowerCase() === config.host.toLowerCase() && stored.port === config.port &&
      stored.encryption === config.encryption && stored.username === config.username) {
      config.password = stored.password;
    }
  }
  const testResult = await sendTestEmail(config, result.data.testEmail);
  if (!testResult.success) {
    return NextResponse.json({ message: testResult.message }, { status: 502 });
  }

  return NextResponse.json({ message: testResult.message });
}

export const POST = withApiContract({
  method: "POST", route: "/api/dashboard/email-settings/test", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);
