import { adminAuthorizationError } from "@/lib/admin-auth";
import { sendTestEmail, type SmtpConfigInput } from "@/lib/smtp";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const TestSchema = z.object({
  fromEmail: z.string().trim().min(1).max(254),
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
});

export async function POST(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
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

  const testResult = await sendTestEmail(config, result.data.testEmail);
  if (!testResult.success) {
    return NextResponse.json({ message: testResult.message }, { status: 502 });
  }

  return NextResponse.json({ message: testResult.message });
}
