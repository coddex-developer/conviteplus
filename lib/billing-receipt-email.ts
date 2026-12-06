import CheckoutChargeDB from "@/models/CheckoutChargeDB";
import CheckoutOrderDB from "@/models/CheckoutOrderDB";
import UserDB from "@/models/UserDB";
import OrganizationMemberDB from "@/models/OrganizationMemberDB";
import { getAdminSettingsRecord, getSmtpSettings } from "@/lib/admin-settings";
import { resolvePublicAppUrl } from "@/lib/email-variables";
import { buildEmailHtml, emailBodyToHtml } from "@/lib/email-notifications";
import { describeSmtpError, isSmtpConfigured, sendNotificationEmail } from "@/lib/smtp";
import { formatDateTimeInTimeZone } from "@/lib/timezone";

const MAX_ATTEMPTS = 3;

export async function sendPendingBillingReceipts(paymentId?: string) {
  const smtp = await getSmtpSettings();
  if (!smtp.enabled || !isSmtpConfigured(smtp)) return { sent: 0, failed: 0 };
  const settings = await getAdminSettingsRecord();
  const appUrl = resolvePublicAppUrl(settings);
  const now = new Date();
  await CheckoutChargeDB.updateMany(
    { receiptStatus: "processing", receiptAttemptedAt: { $lt: new Date(now.getTime() - 15 * 60_000) } },
    { $set: { receiptStatus: "unknown", receiptError: "Envio sem confirmação do provedor." } },
  );
  const candidates = await CheckoutChargeDB.find({
    mode: "production", status: "approved", paymentState: "approved", paidAt: { $ne: null },
    receiptAttempts: { $lt: MAX_ATTEMPTS },
    ...(paymentId ? { providerPaymentId: paymentId } : {}),
    $or: [{ receiptStatus: "pending" }, { receiptStatus: "failed", receiptAttemptedAt: { $lt: new Date(now.getTime() - 60_000) } }],
  }).sort({ receiptAttemptedAt: 1, _id: 1 }).limit(paymentId ? 1 : 5).lean();
  let sent = 0;
  let failed = 0;
  await Promise.all(candidates.map(async candidate => {
    const charge = await CheckoutChargeDB.findOneAndUpdate({
      _id: candidate._id, mode: "production", status: "approved", paymentState: "approved",
      receiptStatus: candidate.receiptStatus, receiptAttempts: candidate.receiptAttempts,
    }, { $set: { receiptStatus: "processing", receiptAttemptedAt: new Date() }, $inc: { receiptAttempts: 1 } }, { new: true }).lean();
    if (!charge) return;
    async function finish(status: "sent" | "failed" | "unknown" | "skipped", error = "") {
      await CheckoutChargeDB.updateOne({ _id: charge!._id, receiptStatus: "processing" }, {
        $set: { receiptStatus: status, receiptError: error, ...(status === "sent" ? { receiptSentAt: new Date() } : {}) },
      });
    }
    let deliveryStarted = false;
    try {
      const order = await CheckoutOrderDB.findOne({ _id: charge.checkoutId, organizationId: charge.organizationId, mode: "production" }).lean();
      if (!order) { await finish("skipped", "Pedido indisponível."); return; }
      const [buyer, membership] = await Promise.all([
        UserDB.findOne({ _id: order.buyerId, role: "organizer", active: true, emailVerifiedAt: { $type: "date" } }).select("login name").lean(),
        OrganizationMemberDB.exists({ userId: order.buyerId, organizationId: order.organizationId, active: true }),
      ]);
      if (!buyer?.login || !membership) { await finish("skipped", "Comprador sem acesso ativo ou e-mail verificado."); return; }
      const monthly = order.kind === "monthly";
      const heading = monthly ? "Sua assinatura ConvitePlus está confirmada!" : "Compra de créditos confirmada";
      const amount = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(order.amountCents / 100);
      const lines = [
        "Olá, " + (buyer.name || "organizador") + "!",
        "Seu pagamento foi aprovado com sucesso.",
        "Plano: " + order.planName,
        "Valor: " + amount,
        "Data do pagamento: " + formatDateTimeInTimeZone(charge.paidAt!),
        monthly ? "Excelente escolha! Sua assinatura foi ativada ou renovada. Organize suas próximas celebrações com mais tranquilidade e consulte sua cobertura e benefícios na sua conta." : "Créditos adquiridos: " + charge.packageCreditGrant + ". Os créditos avulsos não expiram.",
        "Referência: " + String(order._id),
      ];
      const href = appUrl + (monthly ? "/organizador/assinatura" : "/organizador/assinatura/pagamentos");
      const body = lines.join("\n\n");
      deliveryStarted = true;
      await sendNotificationEmail(smtp, { to: buyer.login, subject: heading + " — ConvitePlus", text: body + "\n\n" + href, html: buildEmailHtml(emailBodyToHtml(body), href, { logoOrigin: appUrl, buttonLabel: monthly ? "Conhecer meus benefícios" : "Ver meu pagamento" }) });
      await finish("sent");
      sent++;
    } catch (error) {
      const smtpError = error && typeof error === "object" ? error as { responseCode?: number; command?: string } : {};
      const definite = !deliveryStarted || (typeof smtpError.responseCode === "number" && smtpError.responseCode >= 400) ||
        ["CONN", "EHLO", "AUTH", "MAIL FROM", "RCPT TO"].includes(smtpError.command ?? "");
      await finish(definite ? "failed" : "unknown", describeSmtpError(error));
      failed++;
    }
  }));
  return { sent, failed };
}
