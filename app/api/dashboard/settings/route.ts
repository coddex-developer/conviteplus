import { withApiContract, logApiError } from "@/shared/http/contract";
import { adminAuthorizationError, getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import {
  encryptAdminSecret,
  getCloudinaryCredentials,
  getAdminSettingsForClient,
  getAdminSettingsRecord,
  normalizePublicationCreditCost,
} from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import AdminSettingsDB from "@/models/AdminSettingsDB";
import { NextRequest, NextResponse } from "next/server";
import * as z from "zod";

const optionalEmail = z
  .string()
  .trim()
  .max(254)
  .refine((value) => value === "" || z.email().safeParse(value).success);

const publicAppUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        (url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["localhost", "127.0.0.1"].includes(url.hostname))) &&
        url.pathname === "/" &&
        !url.search &&
        !url.hash &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Informe a URL HTTPS do aplicativo, sem caminho adicional")
  .transform((value) => new URL(value).origin);

const SettingsPatchSchema = z
  .object({
    displayName: z.string().trim().max(100).optional(),
    contactEmail: optionalEmail.optional(),
    contactPhone: z.string().trim().max(30).optional(),
    googleOAuthEnabled: z.boolean().optional(),
    googleClientId: z.string().trim().max(300).optional(),
    googleClientSecret: z.string().trim().max(500).optional(),
    publicAppUrl: publicAppUrlSchema.optional(),
    clearGoogleClientSecret: z.boolean().optional(),
    cloudinaryCloudName: z.string().trim().max(100).optional(),
    cloudinaryApiKey: z.string().trim().max(200).optional(),
    cloudinaryApiSecret: z.string().trim().max(500).optional(),
    clearCloudinaryApiSecret: z.boolean().optional(),
    publicationCreditCost: z.number().int().min(1).max(100).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Informe ao menos uma configuração",
  });

async function handleGET(request: NextRequest) {
  const authorizationError = await adminAuthorizationError(request);
  if (authorizationError) return authorizationError;

  try {
    return NextResponse.json(await getAdminSettingsForClient());
  } catch  {
    logApiError("/api/dashboard/settings");
    return NextResponse.json(
      { message: "Não foi possível carregar as configurações" },
      { status: 500 },
    );
  }
}

async function handlePATCH(request: NextRequest) {
  const actor = await getAdminSession(request).catch(() => undefined);
  if (actor === undefined) {
    return NextResponse.json({ message: "Autenticação indisponível" }, { status: 503 });
  }
  if (!actor) return NextResponse.json({ message: "Acesso não autorizado" }, { status: 401 });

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
    if (settings?.googleOAuthRevisionId && ["googleOAuthEnabled", "googleClientId", "googleClientSecret", "clearGoogleClientSecret"].some((key) => Object.hasOwn(data, key))) {
      return NextResponse.json({ message: "Gerencie as credenciais na página Google OAuth." }, { status: 409 });
    }
    const isChangingCloudinaryCredentials = Boolean(
      data.cloudinaryCloudName !== undefined ||
        data.cloudinaryApiKey !== undefined ||
        data.cloudinaryApiSecret,
    );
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

    if (isChangingCloudinaryCredentials && !data.clearCloudinaryApiSecret) {
      const currentCloudinaryCredentials = await getCloudinaryCredentials();
      const cloudName =
        data.cloudinaryCloudName ?? currentCloudinaryCredentials.cloudName;
      const apiKey =
        data.cloudinaryApiKey ?? currentCloudinaryCredentials.apiKey;
      const apiSecret =
        data.cloudinaryApiSecret ?? currentCloudinaryCredentials.apiSecret;

      if (!cloudName || !apiKey || !apiSecret) {
        return NextResponse.json(
          {
            message:
              "Informe o Cloud name, a API Key e o API Secret para validar a conexão.",
          },
          { status: 400 },
        );
      }

      let cloudinaryResponse: Response;
      try {
        cloudinaryResponse = await fetch(
          `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/ping`,
          {
            headers: {
              Authorization: `Basic ${Buffer.from(`${apiKey}:${apiSecret}`).toString("base64")}`,
            },
            cache: "no-store",
            signal: AbortSignal.timeout(10_000),
          },
        );
      } catch {
        return NextResponse.json(
          {
            message:
              "Não foi possível conectar ao Cloudinary. Verifique a conexão do servidor e tente novamente.",
          },
          { status: 502 },
        );
      }

      if (!cloudinaryResponse.ok) {
        const message =
          cloudinaryResponse.status === 401
            ? "O Cloudinary rejeitou a API Key ou o API Secret. Confira se as credenciais pertencem ao Cloud name informado."
            : cloudinaryResponse.status === 404
              ? "Cloud name não encontrado no Cloudinary. Confira o nome da nuvem informado."
              : cloudinaryResponse.status === 429
                ? "O Cloudinary limitou as verificações. Aguarde um pouco e tente novamente."
                : "O Cloudinary não aceitou a verificação. Confira as credenciais e tente novamente.";
        return NextResponse.json({ message }, { status: 502 });
      }
    }

    const updates: Record<string, string | boolean | number> = {};
    for (const key of [
      "displayName",
      "contactEmail",
      "contactPhone",
      "googleOAuthEnabled",
      "googleClientId",
      "publicAppUrl",
      "cloudinaryCloudName",
      "cloudinaryApiKey",
      "publicationCreditCost",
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
    const cost = data.publicationCreditCost;
    await withDbTransaction(async (session) => {
      const current = cost === undefined ? null : await AdminSettingsDB.findOne({ key: "primary" })
        .select("publicationCreditCost").session(session).lean();
      const saved = await AdminSettingsDB.findOneAndUpdate({ key: "primary" }, update, {
        upsert: true, returnDocument: "after", runValidators: true, session,
      });
      // Persist sensitive settings and their audit evidence in one transaction.
      // Never include credential values in audit data.
      if (Object.keys(data).some((key) => key !== "publicationCreditCost")) {
        await recordAudit({ role: "admin", actorId: actor.id, resourceId: saved._id, action: "admin.settings.update" }, session);
      }
      if (cost !== undefined) {
        const previous = normalizePublicationCreditCost(current?.publicationCreditCost);
        if (previous !== cost) {
          await recordAudit({
            role: "admin", actorId: actor.id, resourceId: saved._id,
            action: "billing.publication_credit_cost.update",
            reason: `${previous} → ${cost} crédito(s) por publicação`,
          }, session);
        }
      }
    });

    return NextResponse.json({
      message: "Configurações salvas",
      settings: await getAdminSettingsForClient(),
    });
  } catch  {
    logApiError("/api/dashboard/settings");
    return NextResponse.json(
      { message: "Não foi possível salvar as configurações" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/dashboard/settings", kind: "private",
  async authorize(request) { const actor = await getAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "none" }, origin: "none",
  rate: { limit: 120, seconds: 60 },
}, handleGET);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/dashboard/settings", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 16384 }, origin: "same-origin",
  rate: { limit: 20, seconds: 60 },
}, handlePATCH);
