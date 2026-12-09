import { withApiContract, logApiError } from "@/shared/http/contract";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession , getFreshAdminSession } from "@/lib/admin-auth";
import { decryptAdminSecret, encryptAdminSecret } from "@/lib/admin-settings";
import { recordAudit } from "@/lib/audit";
import { withDbTransaction } from "@/lib/db-transaction";
import { mercadoPagoMode, mercadoPagoRequest, type MercadoPagoMode } from "@/lib/mercado-pago";
import MercadoPagoSettingsDB from "@/models/MercadoPagoSettingsDB";
import AdminSettingsDB from "@/models/AdminSettingsDB";

const modeSchema = z.object({ mode: mercadoPagoMode }).strict();
const secretSchema = z.string().trim().min(16).max(500);
const settingsSchema = modeSchema.extend({
  accessToken: secretSchema.optional(),
  webhookSecret: secretSchema.optional(),
}).strict();
const accountSchema = z.object({
  id: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  tags: z.array(z.string()).optional(),
});
const modeToggleSchema = z.object({ testModeEnabled: z.boolean() }).strict();

function problem(message: string, status: number) {
  return NextResponse.json({ message }, { status });
}

function loadCredentials(mode: MercadoPagoMode) {
  return MercadoPagoSettingsDB.findOne({ mode }).select("+tokenEncrypted +webhookSecretEncrypted").lean();
}

function credentialFilter(settings: NonNullable<Awaited<ReturnType<typeof loadCredentials>>>) {
  return {
    _id: settings._id,
    tokenEncrypted: settings.tokenEncrypted,
    webhookSecretEncrypted: settings.webhookSecretEncrypted,
  };
}

function changedCredentials() {
  return problem("As credenciais mudaram em outra sessão. Atualize a página e tente novamente.", 409);
}

async function verifyAccount(mode: MercadoPagoMode, accessToken: string) {
  if (mode === "production" && accessToken.startsWith("TEST-")) {
    return { error: problem("Use um Access Token de produção neste ambiente.", 422) };
  }

  const response = await mercadoPagoRequest("/users/me", accessToken).catch(() => null);
  if (!response || response.status === 429 || response.status >= 500) {
    return { error: problem("O Mercado Pago está indisponível para validar o token. Tente novamente em instantes.", 502) };
  }
  if (response.status === 400 || response.status === 401 || response.status === 403) {
    return { error: problem("O Mercado Pago recusou o Access Token. Confira a credencial da aplicação e tente novamente.", 422) };
  }

  const account = accountSchema.safeParse(await response.json().catch(() => null));
  if (!response.ok || !account.success) {
    return { error: problem("O Mercado Pago retornou uma resposta inesperada ao validar o token.", 502) };
  }

  const testSeller = account.data.tags?.includes("test_user") ?? false;
  const testCredential = testSeller || accessToken.startsWith("TEST-");
  if ((mode === "test") !== testCredential) {
    return { error: problem("O Access Token e a conta vendedora devem corresponder ao ambiente selecionado.", 422) };
  }

  return { collectorId: String(account.data.id), testSeller };
}

async function handlePUT(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return problem("Acesso não autorizado. Entre novamente no painel.", 401);

    const body = settingsSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return problem("Confira o ambiente e informe credenciais entre 16 e 500 caracteres.", 400);

    const { mode, accessToken, webhookSecret } = body.data;
    const current = await loadCredentials(mode);
    if (!current && (!accessToken || !webhookSecret)) {
      return problem("Informe o Access Token e a assinatura secreta do webhook para configurar este ambiente.", 400);
    }
    if (!accessToken && !webhookSecret) {
      return problem("Preencha pelo menos uma credencial para atualizar.", 400);
    }

    const token = accessToken ?? decryptAdminSecret(current?.tokenEncrypted);
    if (!token) return problem("Informe um novo Access Token para continuar.", 400);

    const verification = await verifyAccount(mode, token);
    if (verification.error) return verification.error;

    const resetWebhook = webhookSecret || current?.collectorId !== verification.collectorId;
    const fields = {
      collectorId: verification.collectorId,
      testSeller: verification.testSeller,
      checkedAt: new Date(),
      ...(accessToken && { tokenEncrypted: encryptAdminSecret(accessToken) }),
      ...(webhookSecret && { webhookSecretEncrypted: encryptAdminSecret(webhookSecret) }),
      ...(resetWebhook && { firstSignedWebhookAt: null }),
    };

    const saved = await withDbTransaction(async (session) => {
      const settings = current
        ? await MercadoPagoSettingsDB.findOneAndUpdate(credentialFilter(current), { $set: fields }, { session, runValidators: true })
        : (await MercadoPagoSettingsDB.create([{ mode, ...fields }], { session }))[0];
      if (!settings) return false;

      await recordAudit({
        actorId: actor.id,
        role: "admin",
        resourceId: settings._id,
        action: `mercado_pago.credentials_${mode}`,
      }, session);
      return true;
    });

    return saved ? NextResponse.json({ saved: true }) : changedCredentials();
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === 11000) {
      return changedCredentials();
    }
    return problem("Não foi possível salvar as credenciais. Tente novamente.", 500);
  }
}

async function handlePOST(request: NextRequest) {
  try {
    if (!(await getAdminSession(request))) return problem("Acesso não autorizado. Entre novamente no painel.", 401);

    const body = modeSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return problem("Selecione um ambiente válido.", 400);

    const { mode } = body.data;
    const current = await loadCredentials(mode);
    const token = decryptAdminSecret(current?.tokenEncrypted);
    if (!current || !token) return problem("Salve as credenciais deste ambiente antes de testar o token.", 409);

    const verification = await verifyAccount(mode, token);
    if (verification.error) return verification.error;
    if (verification.collectorId !== current.collectorId) {
      return problem("A conta vendedora retornada pelo Mercado Pago difere da conta salva. Confira as credenciais.", 422);
    }

    const result = await MercadoPagoSettingsDB.updateOne(credentialFilter(current), {
      $max: { checkedAt: new Date() },
    });
    return result.matchedCount ? NextResponse.json({ verified: true }) : changedCredentials();
  } catch {
    return problem("Não foi possível verificar a conexão. Tente novamente.", 500);
  }
}

async function handlePATCH(request: NextRequest) {
  try {
    const actor = await getAdminSession(request);
    if (!actor) return problem("Acesso não autorizado. Entre novamente no painel.", 401);
    const body = modeToggleSchema.safeParse(await request.json().catch(() => null));
    if (!body.success) return problem("Selecione um modo válido.", 400);

    const saved = await withDbTransaction(async (session) => {
      const settings = await AdminSettingsDB.findOneAndUpdate(
        { key: "primary" },
        { $set: { mercadoPagoTestMode: body.data.testModeEnabled }, $setOnInsert: { key: "primary" } },
        { upsert: true, new: true, runValidators: true, session },
      );
      await recordAudit({
        actorId: actor.id,
        role: "admin",
        resourceId: settings._id,
        action: body.data.testModeEnabled ? "mercado_pago.test_mode_enable" : "mercado_pago.test_mode_disable",
      }, session);
      return settings;
    });
    return NextResponse.json({
      testModeEnabled: saved.mercadoPagoTestMode === true,
      activeMode: saved.mercadoPagoTestMode === true ? "test" : "production",
    });
  } catch  {
    logApiError("/api/admin/mercado-pago");
    return problem("Não foi possível alterar o modo do Mercado Pago.", 500);
  }
}

export const PUT = withApiContract({
  method: "PUT", route: "/api/admin/mercado-pago", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePUT);

export const POST = withApiContract({
  method: "POST", route: "/api/admin/mercado-pago", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePOST);

export const PATCH = withApiContract({
  method: "PATCH", route: "/api/admin/mercado-pago", kind: "private",
  async authorize(request) { const actor = await getFreshAdminSession(request); return actor ? { subject: actor.id } : null; },
  body: { type: "json", maxBytes: 8192 }, origin: "same-origin",
  rate: { limit: 10, seconds: 60 },
}, handlePATCH);
