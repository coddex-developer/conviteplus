import { minimizeExpiredNotificationData } from "@/lib/privacy-retention";
import { processPrivacyAssetCleanup } from "@/lib/privacy-asset-cleanup";
import { withApiContract, logApiError } from "@/shared/http/contract";
import { timingSafeEqual } from "node:crypto";
import { processOutbox } from "@/lib/notifications/outbox";
import { runEmailNotificationCycle } from "@/lib/email-scheduler";
import { NextRequest, NextResponse } from "next/server";
import { processNotificationDeliveries } from "@/lib/notification-center/delivery";

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : header;
  if (!token) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(token);
  return (
    expected.length === actual.length && timingSafeEqual(expected, actual)
  );
}

async function handleGET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ message: "Não autorizado" }, { status: 401 });
  }

  try {
    const result = await runEmailNotificationCycle();
    let billingReceipts = { sent: 0, failed: 0 };
    try {
      const { sendPendingBillingReceipts } = await import("@/lib/billing-receipt-email");
      billingReceipts = await sendPendingBillingReceipts();
    } catch { logApiError("Falha no ciclo de comprovantes:"); }
    let automations = {processed:0};
    try { automations = await processOutbox({limit:15}); } catch { logApiError("Falha ao processar automações"); }
    let notificationCenter = { processed: 0, pushSent: 0, emailSent: 0, failed: 0 };
    try { notificationCenter = await processNotificationDeliveries({ limit: 25 }); } catch { logApiError("Falha no ciclo da central de notificações"); }
    await minimizeExpiredNotificationData();
    await processPrivacyAssetCleanup(3);
    return NextResponse.json({
      ran: result.ran,
      automations,
      billingReceipts,
      notificationCenter,
      ...(result.reason ? { reason: result.reason } : {}),
      sent: result.sent,
      failed: result.failed,
      skipped: result.skipped,
      alreadySent: result.alreadySent,
      warnings: result.warnings,
    });
  } catch {
    logApiError("Erro ao executar ciclo de notificações por e-mail:");
    return NextResponse.json(
      { message: "Falha ao executar o ciclo de notificações" },
      { status: 500 },
    );
  }
}

export const GET = withApiContract({
  method: "GET", route: "/api/cron/notifications", kind: "cron",
  body: { type: "none" }, origin: "none",
  rate: "none",
  reason: "Autenticação de máquina com segredo comparado em tempo constante e repetição controlada pelos workers.",
  response: "preserve",
}, handleGET);
