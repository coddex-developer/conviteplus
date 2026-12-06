import { timingSafeEqual } from "node:crypto";
import { runEmailNotificationCycle } from "@/lib/email-scheduler";
import { NextRequest, NextResponse } from "next/server";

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

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ message: "Não autorizado" }, { status: 401 });
  }

  try {
    const result = await runEmailNotificationCycle();
    let billingReceipts = { sent: 0, failed: 0 };
    try {
      const { sendPendingBillingReceipts } = await import("@/lib/billing-receipt-email");
      billingReceipts = await sendPendingBillingReceipts();
    } catch (error) { console.error("Falha no ciclo de comprovantes:", error); }
    return NextResponse.json({
      ran: result.ran,
      billingReceipts,
      ...(result.reason ? { reason: result.reason } : {}),
      sent: result.sent,
      failed: result.failed,
      skipped: result.skipped,
      alreadySent: result.alreadySent,
      warnings: result.warnings,
    });
  } catch (error) {
    console.error("Erro ao executar ciclo de notificações por e-mail:", error);
    return NextResponse.json(
      { message: "Falha ao executar o ciclo de notificações" },
      { status: 500 },
    );
  }
}
