import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  encryptAdminSecret,
  decryptAdminSecret,
  getAdminSettingsRecord,
} from "@/lib/admin-settings";
import dbConnect from "@/lib/mongodb";
import {
  DEFAULT_EMAIL_TEMPLATES,
  EMAIL_TEMPLATE_KEYS,
  EMAIL_VARIABLES,
  validateEmailTemplate,
  type EmailTemplateKey,
  type EmailTemplate,
} from "@/lib/email-notifications";
import { verifySmtpConnection, type SmtpConfigInput } from "@/lib/smtp";
import AdminSettingsDB from "@/models/AdminSettingsDB";
import EmailNotificationTemplateDB from "@/models/EmailNotificationTemplateDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const EmailTemplateSchema = z.object({
  subject: z.string().trim().max(300),
  body: z.string().trim().max(10000),
});

const TemplatesSchema = z
  .object({
    confirmed: EmailTemplateSchema.optional(),
    maybe: EmailTemplateSchema.optional(),
    declined: EmailTemplateSchema.optional(),
  })
  .strict();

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
    emailConfirmedReminderDays: z.coerce.number().int().min(0).max(365).optional(),
    emailMaybeReminderDays: z.coerce.number().int().min(0).max(365).optional(),
    emailMaybeFinalReminderDays: z.coerce.number().int().min(0).max(365).optional(),
    templates: TemplatesSchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos uma configuração",
  });

type TemplateMap = Record<EmailTemplateKey, EmailTemplate>;

async function getTemplatesForClient(): Promise<TemplateMap> {
  const record = await EmailNotificationTemplateDB.findOne({
    key: "primary",
  }).lean();
  const result = {} as TemplateMap;
  for (const key of EMAIL_TEMPLATE_KEYS) {
    const stored = record?.[key];
    result[key] = stored?.subject
      ? { subject: stored.subject, body: stored.body }
      : DEFAULT_EMAIL_TEMPLATES[key];
  }
  return result;
}

async function getEmailSettingsForClient() {
  const settings = await getAdminSettingsRecord();
  const templates = await getTemplatesForClient();
  const hasPassword = Boolean(
    decryptAdminSecret(settings?.smtpPasswordEncrypted) ??
      process.env.SMTP_PASSWORD,
  );
  return {
    email: {
      fromEmail:
        settings?.smtpFromEmail ||
        process.env.SMTP_FROM_EMAIL ||
        "coddexdeveloper@conviteplus.online",
      fromName:
        settings?.smtpFromName || process.env.SMTP_FROM_NAME || "ConvitePlus",
      host: settings?.smtpHost || process.env.SMTP_HOST || "",
      port: settings?.smtpPort ?? 465,
      encryption: settings?.smtpEncryption === "starttls" ? "starttls" : "ssl",
      username: settings?.smtpUsername || process.env.SMTP_USERNAME || "",
      hasPassword,
      testedAt: settings?.smtpTestedAt ?? null,
      enabled: settings?.emailNotificationsEnabled ?? false,
      confirmedReminderDays: settings?.emailConfirmedReminderDays ?? 1,
      maybeReminderDays: settings?.emailMaybeReminderDays ?? 3,
      maybeFinalReminderDays: settings?.emailMaybeFinalReminderDays ?? 1,
    },
    templates,
    variables: EMAIL_VARIABLES,
  };
}

export async function PATCH(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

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
    await dbConnect();
    const settings = await getAdminSettingsRecord();

    const updates: Record<string, string | number | boolean | Date | null> = {};
    const keys = [
      "smtpFromEmail",
      "smtpFromName",
      "smtpHost",
      "smtpPort",
      "smtpEncryption",
      "smtpUsername",
      "emailConfirmedReminderDays",
      "emailMaybeReminderDays",
      "emailMaybeFinalReminderDays",
    ] as const;
    for (const key of keys) {
      if (data[key] !== undefined) updates[key] = data[key];
    }

    const unset: Record<string, 1> = {};
    if (data.clearSmtpPassword) {
      unset.smtpPasswordEncrypted = 1;
      updates.emailNotificationsEnabled = false;
    }
    if (data.smtpPassword) {
      updates.smtpPasswordEncrypted = encryptAdminSecret(data.smtpPassword);
      delete unset.smtpPasswordEncrypted;
    }

    if (data.templates) {
      const templateRecord =
        (await EmailNotificationTemplateDB.findOne({ key: "primary" })) ??
        new EmailNotificationTemplateDB({ key: "primary" });
      const issues: string[] = [];
      for (const key of EMAIL_TEMPLATE_KEYS) {
        const incoming = data.templates[key];
        if (!incoming) continue;
        const validation = validateEmailTemplate(incoming, key);
        if (!validation.valid) {
          const label =
            key === "confirmed"
              ? "Lembrete de evento próximo"
              : key === "maybe"
                ? "Lembrete de confirmação"
                : "Convite ainda disponível";
          issues.push(`${label}: ${validation.issues.join(", ")}`);
          continue;
        }
        templateRecord[key].subject = incoming.subject;
        templateRecord[key].body = incoming.body;
      }
      if (issues.length > 0) {
        return NextResponse.json({ message: issues.join(" · ") }, { status: 400 });
      }
      await templateRecord.save();
    }

    const effective = {
      fromEmail: String(
        updates.smtpFromEmail ??
          settings?.smtpFromEmail ??
          "coddexdeveloper@conviteplus.online",
      ),
      fromName: String(
        updates.smtpFromName ?? settings?.smtpFromName ?? "ConvitePlus",
      ),
      host: String(updates.smtpHost ?? settings?.smtpHost ?? ""),
      port: Number(updates.smtpPort ?? settings?.smtpPort ?? 465),
      encryption: ((updates.smtpEncryption ??
        settings?.smtpEncryption ??
        "ssl") === "starttls"
        ? "starttls"
        : "ssl") as "ssl" | "starttls",
      username: String(
        updates.smtpUsername ?? settings?.smtpUsername ?? "",
      ),
      password: data.smtpPassword
        ? data.smtpPassword
        : (decryptAdminSecret(settings?.smtpPasswordEncrypted) ??
          process.env.SMTP_PASSWORD ??
          ""),
    } satisfies SmtpConfigInput;

    const wantEnabled = data.emailNotificationsEnabled === true;
    if (wantEnabled) {
      const verification = await verifySmtpConnection(effective);
      if (!verification.success) {
        updates.emailNotificationsEnabled = false;
        updates.smtpTestedAt = null;
        const updateOnFailure: Record<string, unknown> = {
          $set: updates,
          $setOnInsert: { key: "primary" },
          ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
        };
        await (settings
          ? settings.updateOne(updateOnFailure)
          : AdminSettingsDB.updateOne({ key: "primary" }, updateOnFailure, {
              upsert: true,
            }));
        return NextResponse.json(
          {
            message:
              "A conexão SMTP falhou ao validar a ativação: " +
              verification.message +
              " As configurações foram salvas, mas os envios automáticos continuam desativados.",
            settings: await getEmailSettingsForClient(),
          },
          { status: 400 },
        );
      }
      updates.emailNotificationsEnabled = true;
      updates.smtpTestedAt = new Date();
    } else if (data.emailNotificationsEnabled === false) {
      updates.emailNotificationsEnabled = false;
    }

    const update: Record<string, unknown> = {
      $set: updates,
      $setOnInsert: { key: "primary" },
      ...(Object.keys(unset).length > 0 ? { $unset: unset } : {}),
    };
    await (settings
      ? settings.updateOne(update)
      : AdminSettingsDB.updateOne({ key: "primary" }, update, { upsert: true }));

    return NextResponse.json({
      message: "Configurações de e-mail salvas",
      settings: await getEmailSettingsForClient(),
    });
  } catch (error) {
    console.error("Erro ao salvar configurações de e-mail:", error);
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar as configurações de e-mail",
      },
      { status: 500 },
    );
  }
}

