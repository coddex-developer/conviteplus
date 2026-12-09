import { withApiContract, logApiError } from "@/shared/http/contract";
import { adminAuthorizationError, getAdminSession } from "@/lib/admin-auth";
import {
  encryptAdminSecret,
  getAdminSettingsRecord,
  getSmtpSettings,
} from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import dbConnect from "@/lib/mongodb";
import { isAllowedSmtpDestination, verifySmtpConnection, type SmtpConfigInput } from "@/lib/smtp";
import AdminSettingsDB from "@/models/AdminSettingsDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const emailString = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === "" || z.email().safeParse(value).success);

const SettingsPatchSchema = z
  .object({
    smtpFromEmail: emailString.optional(),
    smtpFromName: z.string().trim().max(100).optional(),
    smtpHost: z.string().trim().max(255).optional(),
    smtpPort: z.coerce.number().int().min(1).max(65535).optional(),
    smtpEncryption: z.enum(["ssl", "starttls"]).optional(),
    smtpUsername: z.string().trim().max(255).optional(),
    smtpPassword: z.string().max(500).optional(),
    clearSmtpPassword: z.boolean().optional(),
    emailNotificationsEnabled: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos uma configuração",
  });

async function getEmailSettingsForClient() {
  const { password, ...email } = await getSmtpSettings();
  return { email: { ...email, hasPassword: Boolean(password) } };
}

async function handleGET(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    await dbConnect();
    return NextResponse.json(await getEmailSettingsForClient());
  } catch  {
    logApiError("/api/dashboard/email-settings");
    return NextResponse.json(
      { message: "Não foi possível carregar as configurações de e-mail" },
      { status: 500 },
    );
  }
}

async function handlePATCH(request: NextRequest) {

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corpo JSON inválido" }, { status: 400 });
  }

  const result = SettingsPatchSchema.safeParse(body);
  if (!result.success) {
    return NextResponse.json(
      { message: "Confira os dados informados", issues: result.error.issues },
      { status: 400 },
    );
  }

  const data = result.data;

  try {
    const actor = await getAdminSession(request);
    if (!actor) return NextResponse.json({ message: "Acesso não autorizado." }, { status: 401 });
    const settings = await getAdminSettingsRecord();

    const updates: Record<string, string | number | boolean | Date | null> = {};
    const keys = [
      "smtpFromEmail",
      "smtpFromName",
      "smtpHost",
      "smtpPort",
      "smtpEncryption",
      "smtpUsername",
    ] as const;
    for (const key of keys) {
      if (data[key] !== undefined) updates[key] = data[key];
    }

    const unset: Record<string, 1> = {};
    if (data.clearSmtpPassword) {
      unset.smtpPasswordEncrypted = 1;
      unset.smtpHost = 1;
      unset.smtpUsername = 1;
      updates.emailNotificationsEnabled = false;
      updates.smtpTestedAt = null;
    }
    if (data.smtpPassword) {
      updates.smtpPasswordEncrypted = encryptAdminSecret(data.smtpPassword);
      delete unset.smtpPasswordEncrypted;
      delete unset.smtpHost;
      delete unset.smtpUsername;
    }

    const stored = await getSmtpSettings();
    const effective = {
      fromEmail: data.smtpFromEmail || stored.fromEmail,
      fromName: data.smtpFromName || stored.fromName,
      host: data.smtpHost || stored.host,
      port: data.smtpPort ?? stored.port,
      encryption: data.smtpEncryption ?? stored.encryption,
      username: data.smtpUsername || stored.username,
      password: data.smtpPassword || stored.password,
    } satisfies SmtpConfigInput;

    if (!data.clearSmtpPassword && effective.host && !isAllowedSmtpDestination(effective.host, effective.port, effective.encryption)) {
      return NextResponse.json({ message: "Use um servidor SMTP autorizado com TLS na porta 465 ou STARTTLS na 587." }, { status: 400 });
    }
    const transportChanged = keys.some((key) => data[key] !== undefined) || Boolean(data.smtpPassword);
    const wantEnabled = !data.clearSmtpPassword && (data.emailNotificationsEnabled ?? (transportChanged && settings?.emailNotificationsEnabled === true));
    if (wantEnabled) {
      const verification = await verifySmtpConnection(effective);
      if (!verification.success) {
        return NextResponse.json({ message: verification.message }, { status: 400 });
      }
      updates.emailNotificationsEnabled = true;
      updates.smtpTestedAt = new Date();
    } else if (data.emailNotificationsEnabled === false || transportChanged) {
      updates.emailNotificationsEnabled = false;
      if (transportChanged) updates.smtpTestedAt = null;
    }

    const update: Record<string, unknown> = {
      $set: updates,
      $setOnInsert: { key: "primary" },
      ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
    };
    const saved = await withDbTransaction(async (session) => {
      const current = await AdminSettingsDB.findOne({ key: "primary" }).session(session);
      if (current?.updatedAt?.getTime() !== settings?.updatedAt?.getTime()) return false;
      const result = await AdminSettingsDB.findOneAndUpdate({ key: "primary" }, update, { upsert: true, new: true, session });
      await recordAudit({ actorId: actor.id, role: "admin", resourceId: result._id, action: "smtp.update" }, session);
      return true;
    });
    if (!saved) return NextResponse.json({ message: "As configurações mudaram. Recarregue a página antes de salvar." }, { status: 409 });

    return NextResponse.json({
      message: "Configurações de e-mail salvas",
      settings: await getEmailSettingsForClient(),
    });
  } catch  {
    logApiError("/api/dashboard/email-settings");
    return NextResponse.json(
      {
        message:
          "Não foi possível salvar as configurações de e-mail",
      },
      { status: 500 },
    );
  }
}


export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/email-settings", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/dashboard/email-settings", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
