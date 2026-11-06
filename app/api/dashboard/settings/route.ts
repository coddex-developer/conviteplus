import { adminAuthorizationError } from "@/lib/admin-auth";
import {
  encryptAdminSecret,
  getAdminSettingsForClient,
  getAdminSettingsRecord,
} from "@/lib/admin-settings";
import AdminSettingsDB from "@/models/AdminSettingsDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === "" || z.email().safeParse(value).success);

const SettingsPatchSchema = z
  .object({
    displayName: z.string().trim().max(100).optional(),
    contactEmail: optionalEmail.optional(),
    contactPhone: z.string().trim().max(30).optional(),
    googleOAuthEnabled: z.boolean().optional(),
    googleClientId: z.string().trim().max(300).optional(),
    googleClientSecret: z.string().trim().max(500).optional(),
    clearGoogleClientSecret: z.boolean().optional(),
    cloudinaryCloudName: z.string().trim().max(100).optional(),
    cloudinaryApiKey: z.string().trim().max(200).optional(),
    cloudinaryApiSecret: z.string().trim().max(500).optional(),
    clearCloudinaryApiSecret: z.boolean().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos uma configuração",
  });

export async function GET(request: NextRequest) {
  const authorizationError = adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    return NextResponse.json(await getAdminSettingsForClient());
  } catch (error) {
    console.error("Erro ao carregar configurações administrativas:", error);
    return NextResponse.json(
      { message: "Não foi possível carregar as configurações" },
      { status: 500 },
    );
  }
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

  try {
    const data = result.data;
    const settings = await getAdminSettingsRecord();
    const isChangingGoogleCredentials = Boolean(
      data.googleClientSecret ||
        (data.googleClientId &&
          data.googleClientId !== settings?.googleClientId),
    );
    const effectiveGoogleClientId =
      data.googleClientId ?? settings?.googleClientId ?? process.env.GOOGLE_OAUTH_CLIENT_ID;
    const effectiveGoogleClientSecret =
      data.googleClientSecret ||
      (settings?.googleClientSecretEncrypted
        ? true
        : Boolean(process.env.GOOGLE_OAUTH_CLIENT_SECRET));

    if (
      (data.googleOAuthEnabled === true || isChangingGoogleCredentials) &&
      !data.clearGoogleClientSecret &&
      (!effectiveGoogleClientId || !effectiveGoogleClientSecret)
    ) {
      return NextResponse.json(
        {
          message:
            "Informe o OAuth Client ID e o Client Secret para configurar o Google OAuth.",
        },
        { status: 400 },
      );
    }

    const updates: Record<string, string | boolean> = {};
    for (const key of [
      "displayName",
      "contactEmail",
      "contactPhone",
      "googleOAuthEnabled",
      "googleClientId",
      "cloudinaryCloudName",
      "cloudinaryApiKey",
    ] as const) {
      if (data[key] !== undefined) updates[key] = data[key];
    }

    const unset: Record<string, 1> = {};
    if (data.clearGoogleClientSecret) {
      unset.googleClientSecretEncrypted = 1;
      unset.googleClientId = 1;
      updates.googleOAuthEnabled = false;
    }
    if (data.googleClientSecret) {
      updates.googleClientSecretEncrypted = encryptAdminSecret(data.googleClientSecret);
      delete unset.googleClientSecretEncrypted;
      delete unset.googleClientId;
    }
    if (data.clearCloudinaryApiSecret) {
      unset.cloudinaryApiSecretEncrypted = 1;
    }
    if (data.cloudinaryApiSecret) {
      updates.cloudinaryApiSecretEncrypted = encryptAdminSecret(
        data.cloudinaryApiSecret,
      );
      delete unset.cloudinaryApiSecretEncrypted;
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
      message: "Configurações salvas",
      settings: await getAdminSettingsForClient(),
    });
  } catch (error) {
    console.error("Erro ao salvar configurações administrativas:", error);
    return NextResponse.json(
      {
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar as configurações",
      },
      { status: 500 },
    );
  }
}
