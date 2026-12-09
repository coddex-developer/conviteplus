import dbConnect from "@/lib/mongodb";
import EmailNotificationDB from "@/models/EmailNotificationDB";
import NotificationOutboxDB from "@/models/NotificationOutboxDB";
import WebhookEventDB from "@/models/WebhookEventDB";

/** Remove delivery payloads after 90 days, retaining dedupe receipts and unresolved deliveries. */
export async function minimizeExpiredNotificationData(now = new Date()) {
  await dbConnect();
  const cutoff = new Date(now.getTime() - 90 * 86400_000);
  const [emails, outbox, webhooks] = await Promise.all([
    EmailNotificationDB.updateMany({ status: { $in: ["sent", "failed", "skipped"] }, updatedAt: { $lt: cutoff } }, {
      $set: { guestName: "", guestPhone: "", email: "", error: "" },
    }, { timestamps: false }),
    NotificationOutboxDB.updateMany({ status: { $in: ["accepted", "failed", "cancelled", "suppressed"] }, updatedAt: { $lt: cutoff } }, {
      $set: { payload: {}, error: "", reason: "", messageId: null, claimToken: null },
    }, { timestamps: false }),
    WebhookEventDB.updateMany({ error: { $nin: [null, "", "WEBHOOK_RECONCILIATION_FAILED"] } }, {
      $set: { error: "WEBHOOK_RECONCILIATION_FAILED" },
    }),
  ]);
  return { emails: emails.modifiedCount, outbox: outbox.modifiedCount, webhooks: webhooks.modifiedCount };
}
